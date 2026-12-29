import type { WeeklySlotConfig } from '@/features/billing-core/weekly-slot';
import { isWeeklySlotDue } from '@/features/billing-core/weekly-slot';
import { PayloadSettingsAdapter } from '@/features/billing/adapters/payload-settings.adapter';
import type { BillingAdminDocumentKey } from '@/features/billing/admin-documents';
import { flattenHofEvents } from '@/features/billing/services/hof-events';
import { parseRecipients } from '@/features/billing/services/send-weekly-report';
import { BillingTaskSlug } from '@/features/billing/types';
import {
  queueBackgroundEmail,
  sendEmailByHand,
} from '@/features/payload-cms/payload-cms/utils/email-outbox';
import { maskEmailAddresses } from '@/features/payload-cms/payload-cms/utils/mail-error-for-log';
import type { BillParticipant } from '@/features/payload-cms/payload-types';
import { HITOBITO_CONFIG } from '@/lib/hitobito';
import { randomUUID } from 'node:crypto';
import type { Payload } from 'payload';

/** How long a reminder run may hold its lock before it is assumed dead. */
const RUN_LOCK_TTL_SECONDS = 30 * 60;

/** The reminder settings, as stored on the `bill-settings` global. */
export interface PflichtangabenReminderConfig extends WeeklySlotConfig {
  minDaysMissing?: number | null;
  subject?: string | null;
  body?: string | null;
}

/** One event of a Hof, reduced to what a reminder needs. See `flattenHofEvents`. */
export interface ReminderEventSettings {
  eventId?: string | null;
  eventName?: string | null;
  addressManagerEmails?: string | null;
  /** The synced AVPs behind `addressManagerEmails`, which is where the names come from. */
  addressManagers?: { name?: string | null; email?: string | null }[] | null | undefined;
  reminderRecipientsOverride?: string | null;
}

/** The mail that goes to one Hof: its Adressverwalter and the registrations to fix. */
export interface EventReminderGroup {
  eventId: string;
  eventName: string;
  recipients: string[];
  /** How to address the recipients, one entry each; empty unless every one is known. */
  recipientNames: string[];
  participants: BillParticipant[];
}

export interface PflichtangabenReminderSummary {
  sent: boolean;
  /** Why nothing was sent, when nothing was. */
  reason?: string | undefined;
  mailCount: number;
  /** Set when the mail server refused a reminder sent by hand for its limit, so it waits. */
  queuedCount?: number;
  participantCount: number;
  errors: string[];
  /** Set when another worker was already executing this very run; see `RunLockPort`. */
  duplicate?: boolean;
  /** Admin documents an operator has to fix for the next run to reach everyone. */
  relatedDocuments?: BillingAdminDocumentKey[];
}

const DEFAULT_SUBJECT = 'conveniat27 – fehlende Pflichtangaben in {{eventName}}';

const DEFAULT_BODY =
  'Hallo {{names}}\n\nBei {{count}} Anmeldung(en) für {{eventName}} fehlen Pflichtangaben. Diese Anmeldungen können erst verrechnet werden, wenn die Angaben in der Cevi.DB vollständig sind. Bitte ergänzt die folgenden Angaben:';

const CLOSING =
  'Sobald die Angaben in der Cevi.DB ergänzt sind, werden die Anmeldungen beim nächsten Abgleich automatisch verrechnet.\n\nFreundliche Grüsse\n\n{{signatur :: Ressort Finanzen}}';

/** The reason a manual send reports when the row does not have missing mandatory fields. */
export const NOT_MISSING_REASON =
  'Bei dieser Anmeldung fehlen keine Pflichtangaben, es wurde keine Erinnerung versendet.';

/**
 * The missing-field lists are `json` columns, so the renderer sees whatever a sync last
 * wrote — including the shapes a draft or an older sync produced.
 */
const readFieldNames = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === 'string' && entry.trim() !== '');
};

/**
 * The registrations old enough to chase.
 *
 * A registration that arrived this morning is incomplete because nobody has had time yet,
 * not because it was forgotten, so the age is counted from the first sync. A row without a
 * usable `firstSyncDate` is left out rather than treated as infinitely old.
 */
export function selectOverdueParticipants(
  participants: BillParticipant[],
  now: Date,
  minDays: number,
): BillParticipant[] {
  return participants.filter((participant) => {
    if (participant.status !== 'pflichtangaben_missing') return false;
    const firstSync = participant.firstSyncDate;
    if (typeof firstSync !== 'string' || firstSync === '') return false;
    const since = new Date(firstSync);
    if (Number.isNaN(since.getTime())) return false;
    return (now.getTime() - since.getTime()) / 86_400_000 >= minDays;
  });
}

/**
 * Six rather than seven, for the same reason as the weekly slot guard: a run that went out
 * an hour late last week must not push this week's reminder out of its window.
 */
const RESEND_AFTER_DAYS = 6;

/**
 * The registrations nobody has been reminded about recently.
 *
 * A failed delivery leaves `lastSentAt` where it was, so the next hourly tick retries —
 * and without this the Höfe whose mail *did* go out would be chased again an hour later.
 * The audit trail is the only record of who was reached, so it is what decides.
 *
 * `syncHistory` is a `json` column, so every field of an entry is read defensively.
 */
export function selectNotRecentlyReminded(
  participants: BillParticipant[],
  now: Date,
  days: number = RESEND_AFTER_DAYS,
): BillParticipant[] {
  return participants.filter((participant) => {
    const history = Array.isArray(participant.syncHistory) ? participant.syncHistory : [];
    return !history.some((entry) => {
      const { action, date } = (entry ?? {}) as { action?: unknown; date?: unknown };
      if (action !== 'pflichtangaben_reminder_sent') return false;
      if (typeof date !== 'string') return false;
      const sent = new Date(date);
      if (Number.isNaN(sent.getTime())) return false;
      return (now.getTime() - sent.getTime()) / 86_400_000 < days;
    });
  });
}

/**
 * What to call an AVP in the greeting: the v/o where there is one, as Cevi people address
 * each other, otherwise the full name. `name` is formatted by `formatUserFullName`.
 */
const greetingName = (name: string): string => {
  const [, nickname] = /(?:^|\s)v\/o\s+(.+)$/i.exec(name) ?? [];
  return (nickname ?? name).trim();
};

/**
 * The names behind a list of recipients, in the order the mail goes out.
 *
 * All or nothing: an override address has no name on the Hof, and greeting two of three
 * recipients reads as if the third was not meant, so one unknown address empties the list.
 *
 * `addressManagers` is written by the Hof sync and read back from the database, so a row
 * synced before the names existed has neither.
 */
export function resolveRecipientNames(
  recipients: string[],
  addressManagers: ReminderEventSettings['addressManagers'],
): string[] {
  const names = new Map<string, string>();
  for (const manager of Array.isArray(addressManagers) ? addressManagers : []) {
    if (typeof manager.email !== 'string' || typeof manager.name !== 'string') continue;
    const name = greetingName(manager.name);
    if (name !== '') names.set(manager.email.toLowerCase(), name);
  }

  const resolved = recipients.map((recipient) => names.get(recipient.toLowerCase()));
  return resolved.every((name): name is string => name !== undefined) ? resolved : [];
}

/** «Pfiff», «Pfiff und Sirius», «Pfiff, Sirius und Fuchs» — or «zusammen» for nobody known. */
export function formatRecipientNames(names: string[]): string {
  if (names.length === 0) return 'zusammen';
  if (names.length === 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} und ${names.at(-1) ?? ''}`;
}

/**
 * Splits the registrations into one mail per Hof.
 *
 * An event whose settings row has no addresses is still returned, with an empty recipient
 * list: the caller has to report that nobody is being told, because silence here looks
 * exactly like "there is nothing to fix".
 */
export function groupRemindersByEvent(
  participants: BillParticipant[],
  events: ReminderEventSettings[],
): EventReminderGroup[] {
  const groups = new Map<string, EventReminderGroup>();

  for (const participant of participants) {
    const eventId = participant.eventId;
    const existing = groups.get(eventId);
    if (existing) {
      existing.participants.push(participant);
      continue;
    }

    const settings = events.find((event) => event.eventId === eventId);
    const recipients = parseRecipients(
      settings?.reminderRecipientsOverride,
      settings?.addressManagerEmails,
    );
    groups.set(eventId, {
      eventId,
      eventName: settings?.eventName ?? participant.eventName ?? eventId,
      recipients,
      recipientNames: resolveRecipientNames(recipients, settings?.addressManagers),
      participants: [participant],
    });
  }

  return [...groups.values()];
}

/** Fills the placeholders the subject and the intro may use. */
export function applyReminderPlaceholders(
  template: string,
  values: { eventName: string; count: number; names: string },
): string {
  return template
    .replaceAll('{{names}}', values.names)
    .replaceAll('{{eventName}}', values.eventName)
    .replaceAll('{{count}}', String(values.count));
}

const participationUrl = (participant: BillParticipant, hitobitoBaseUrl: string): string =>
  `${hitobitoBaseUrl}/groups/${participant.groupId}/events/${participant.eventId}/participations/${participant.participationUuid}`;

/**
 * The mail body: the operator's intro, one block per registration, and a closing line.
 *
 * The Cevi.DB link is per participation rather than per person, because that is the page
 * an Adressverwalter has to open to fill the Anmeldeangaben in.
 */
export function renderReminderText(input: {
  eventName: string;
  participants: BillParticipant[];
  intro: string;
  hitobitoBaseUrl: string;
}): string {
  const blocks = input.participants.map((participant) => {
    const nickname =
      typeof participant.nickname === 'string' && participant.nickname.trim() !== ''
        ? ` (${participant.nickname})`
        : '';
    const lines = [
      `${participant.fullName}${nickname}`,
      participationUrl(participant, input.hitobitoBaseUrl),
    ];

    const stammdaten = readFieldNames(participant.missingStammdaten);
    if (stammdaten.length > 0) lines.push(`Fehlende Stammdaten: ${stammdaten.join(', ')}`);

    const anmeldeangaben = readFieldNames(participant.missingAnmeldeangaben);
    if (anmeldeangaben.length > 0)
      lines.push(`Fehlende Anmeldeangaben: ${anmeldeangaben.join(', ')}`);

    return lines.join('\n');
  });

  return [input.intro, ...blocks, CLOSING].join('\n\n');
}

/** Whether this hour is the reminder's configured slot. */
export function isReminderDue(
  config: PflichtangabenReminderConfig | null | undefined,
  now: Date,
): { due: boolean; reason?: string | undefined } {
  return isWeeklySlotDue(config, now);
}

/**
 * Appends one entry to the participant's audit trail without touching its status.
 *
 * The document is re-read immediately before the write: the rows this run started from
 * were loaded before the mails went out, and a sync finishing in between writes its own
 * history entries — appending to the stale snapshot would drop them.
 */
const appendHistory = async (
  payload: Payload,
  participantId: string,
  entry: Record<string, unknown>,
): Promise<void> => {
  const fresh = await payload.findByID({
    collection: 'bill-participants',
    id: participantId,
    depth: 0,
    context: { internal: true },
  });
  const history = Array.isArray(fresh.syncHistory) ? fresh.syncHistory : [];
  await payload.update({
    collection: 'bill-participants',
    id: participantId,
    context: { internal: true },
    data: { syncHistory: [...history, entry] },
  });
};

/**
 * Emails every Hof the registrations of theirs that cannot be billed yet.
 *
 * `force` skips the schedule check, and `participantId` narrows the run to a single
 * registration so an operator can chase one person without waiting for the weekly slot.
 * That manual send deliberately skips the age check — an operator asking for it has
 * already decided the registration is overdue — and does not move `lastSentAt`, which
 * belongs to the scheduled run.
 */
export async function sendPflichtangabenReminders(
  payload: Payload,
  options: {
    force?: boolean;
    participantId?: string;
    /** Identifies the run. Queued tasks pass their job id; see `RunLockPort`. */
    runOwner?: string;
  } = {},
): Promise<PflichtangabenReminderSummary> {
  // Both replicas poll the job queue, so two executions can read the same stale
  // `lastSentAt` and both decide the slot is due — and every Hof gets its reminder twice.
  //
  // Imported lazily: the adapter reaches Redis, which reads the validated environment at
  // module load, and that would make this module unimportable from a unit test of the
  // pure functions above.
  const { RedisRunLockAdapter } =
    await import('@/features/billing/adapters/redis-run-lock.adapter');
  const { classifyLockConflict } = await import('@/features/billing/ports/run-lock.port');

  const owner = options.runOwner ?? `request:${randomUUID()}`;
  const lockResult = await new RedisRunLockAdapter().acquire(
    BillingTaskSlug.SendPflichtangabenReminders,
    RUN_LOCK_TTL_SECONDS,
    owner,
  );

  if (!lockResult.acquired) {
    if (classifyLockConflict(lockResult.heldBy, owner) === 'duplicate-worker') {
      // The same queued job, picked up by both replicas. The worker holding the lock is
      // doing exactly the work that was asked for; this one has nothing to report.
      payload.logger.info(
        `Pflichtangaben reminders for job ${owner} are already running on another worker; skipping this duplicate execution.`,
      );
      return {
        sent: false,
        duplicate: true,
        mailCount: 0,
        participantCount: 0,
        errors: [],
      };
    }

    payload.logger.warn(
      `Refused to start Pflichtangaben reminders for ${owner}: run ${lockResult.heldBy ?? 'unknown'} holds the lock.`,
    );
    return {
      sent: false,
      mailCount: 0,
      participantCount: 0,
      errors: ['Es läuft bereits ein Erinnerungsversand.'],
    };
  }

  try {
    return await sendPflichtangabenRemindersLocked(payload, options);
  } finally {
    await lockResult.lock.release();
  }
}

async function sendPflichtangabenRemindersLocked(
  payload: Payload,
  options: { force?: boolean; participantId?: string },
): Promise<PflichtangabenReminderSummary> {
  const settings = await payload.findGlobal({ slug: 'bill-settings', context: { internal: true } });
  const config = (settings as { pflichtangabenReminder?: PflichtangabenReminderConfig })
    .pflichtangabenReminder;
  const now = new Date();

  if (options.force !== true) {
    const due = isReminderDue(config, now);
    if (!due.due)
      return { sent: false, reason: due.reason, mailCount: 0, participantCount: 0, errors: [] };
  }

  const found = await payload.find({
    collection: 'bill-participants',
    where:
      options.participantId === undefined
        ? { status: { equals: 'pflichtangaben_missing' } }
        : { id: { equals: options.participantId } },
    limit: 10_000,
    context: { internal: true },
  });

  const minDays = typeof config?.minDaysMissing === 'number' ? config.minDaysMissing : 7;
  const overdue =
    options.participantId === undefined
      ? selectNotRecentlyReminded(selectOverdueParticipants(found.docs, now, minDays), now)
      : // The manual send is an operator asking for this row now, so neither the age nor
        // the re-send guard applies to it.
        found.docs.filter((participant) => participant.status === 'pflichtangaben_missing');

  if (options.participantId !== undefined && overdue.length === 0)
    return {
      sent: false,
      reason: NOT_MISSING_REASON,
      mailCount: 0,
      participantCount: 0,
      errors: [],
    };

  // Read per Hof rather than through `getHofEvents`: the flat event rows deliberately leave
  // the AVPs' names on the Hof, and the greeting needs them.
  const hoefe = await new PayloadSettingsAdapter(payload).getHoefe();
  const hofEvents = hoefe.flatMap((hof) =>
    flattenHofEvents([hof]).map((event): ReminderEventSettings => ({
      ...event,
      addressManagers: hof.addressManagers,
    })),
  );
  const groups = groupRemindersByEvent(overdue, hofEvents);
  const errors: string[] = [];
  let mailCount = 0;
  let queuedCount = 0;
  let participantCount = 0;
  /** Whether every Hof that had recipients was actually reached. */
  let allDelivered = true;

  for (const group of groups) {
    if (group.recipients.length === 0) {
      errors.push(
        `Für ${group.eventName} sind keine Empfänger hinterlegt; ${String(group.participants.length)} Anmeldung(en) wurden nicht gemeldet.`,
      );
      continue;
    }

    const placeholders = {
      eventName: group.eventName,
      count: group.participants.length,
      names: formatRecipientNames(group.recipientNames),
    };
    const subject = applyReminderPlaceholders(config?.subject ?? DEFAULT_SUBJECT, placeholders);
    const text = renderReminderText({
      eventName: group.eventName,
      participants: group.participants,
      intro: applyReminderPlaceholders(config?.body ?? DEFAULT_BODY, placeholders),
      hitobitoBaseUrl: HITOBITO_CONFIG.baseUrl,
    });

    const mail = { to: group.recipients.join(', '), subject, text };
    const participantIds = group.participants.map((participant) => participant.id);
    // The weekly run goes through the outgoing mail queue, which paces it. A reminder an
    // operator sends for one registration is mail somebody is waiting for, so it only waits
    // when the mail server refuses it for its limit.
    const delivery =
      options.participantId === undefined
        ? await queueBackgroundEmail(payload, mail, participantIds)
        : await sendEmailByHand(payload, mail, { billParticipantId: participantIds });

    const logFields = {
      'outgoing_email.id': delivery.outgoingEmailId,
      'event.id': group.eventId,
      'event.name': group.eventName,
      'bill_participant.id': participantIds,
    };

    if (!delivery.success && delivery.queued !== true) {
      // The SMTP failure is already on the outgoing-emails row. What matters here is that
      // nothing reached this Hof, so its registrations must not look chased.
      allDelivered = false;
      errors.push(
        `Die Erinnerung für ${group.eventName} konnte nicht versendet werden: ${delivery.error ?? 'unbekannter Fehler'}`,
      );
      payload.logger.warn({
        ...logFields,
        'smtp.error': maskEmailAddresses(delivery.error ?? 'unknown error'),
        msg: 'Pflichtangaben reminder was not delivered.',
      });
      continue;
    }

    const entry = {
      date: now.toISOString(),
      action: 'pflichtangaben_reminder_sent',
      recipients: group.recipients,
    };
    for (const participant of group.participants)
      await appendHistory(payload, participant.id, entry);

    mailCount += 1;
    if (delivery.queued === true) queuedCount += 1;
    participantCount += group.participants.length;
    payload.logger.debug({ ...logFields, msg: 'Pflichtangaben reminder sent.' });
  }

  // Left where it is when a mail failed, so the next hourly tick retries this week rather
  // than waiting for the next slot. The Höfe already reached are kept out of that retry
  // by `selectNotRecentlyReminded`.
  if (options.participantId === undefined && allDelivered) {
    await payload.updateGlobal({
      slug: 'bill-settings',
      context: { internal: true },
      data: {
        pflichtangabenReminder: { ...config, lastSentAt: now.toISOString() },
      } as never,
    });
  }

  payload.logger.info(
    `Pflichtangaben reminders: ${String(mailCount)} mail(s) for ${String(participantCount)} registration(s), ${String(errors.length)} Hof/Höfe without recipients.`,
  );

  return {
    sent: mailCount > 0,
    mailCount,
    ...(queuedCount > 0 ? { queuedCount } : {}),
    participantCount,
    errors,
    // The recipients are set per Hof, so that is where a missing one is fixed.
    ...(errors.length > 0 ? { relatedDocuments: ['hoefe' as const] } : {}),
  };
}
