import { HitobitoServiceAdapter } from '@/features/billing/adapters/hitobito-service.adapter';
import { PayloadParticipantRepositoryAdapter } from '@/features/billing/adapters/payload-participant-repository.adapter';
import { PayloadSettingsAdapter } from '@/features/billing/adapters/payload-settings.adapter';
import type {
  HitobitoServicePort,
  SyncedExternalParticipant,
} from '@/features/billing/ports/hitobito-service.port';
import type { ParticipantRepositoryPort } from '@/features/billing/ports/participant-repository.port';
import type { SettingsPort } from '@/features/billing/ports/settings.port';
import {
  ANMELDESTATUS_WRITTEN_ACTION,
  needsAnmeldestatusWriteBack,
  needsPaymentWriteBack,
  PAYMENT_WRITTEN_ACTION,
  writeBackAnmeldestatus,
  writeBackPayment,
} from '@/features/billing/services/anmeldestatus-writeback';
import {
  hasRaisedBill,
  NEEDS_MANUAL_REVIEW,
  PAID,
  resolveSyncStatus,
} from '@/features/billing/services/billing-status';
import type { JobProgressReporter } from '@/features/billing/services/job-progress-reporter';
import {
  isRoleAllowed,
  resolveBilledRoleType,
  validateParticipant,
} from '@/features/billing/services/validation-service';
import type { SyncSummary } from '@/features/billing/types';
import { BillingTaskSlug } from '@/features/billing/types';
import { isAufbauOrAbbaulager } from '@/features/billing/utils';
import { HITOBITO_CONFIG } from '@/lib/hitobito';
import { traceFunction, withSpan } from '@/utils/tracing-helpers';
import { randomUUID } from 'node:crypto';
import type { Payload } from 'payload';

interface BillSettingsEvent {
  eventId: string;
  eventName?: string | null;
  groupId: string;
}

interface SyncHistoryEntry {
  date: string;
  action: string;
  diff?: Record<string, { from: string; to: string }>;
  /** The value written back to the Cevi.DB. */
  value?: string;
  /** Why an already-billed row was parked for manual inspection. */
  reviewReason?: string;
}

/** What the sync needs of a logger; `debug` is absent in the unit tests. */
interface SyncLogger {
  info: (message: string) => void;
  warn: (message: string) => void;
  error: (message: string) => void;
  debug?: (message: string) => void;
}

/**
 * Statuses for which the Cevi.DB must read "Rechnung gestellt". That is written when the
 * bill's mail is queued, so a bill still waiting to leave counts.
 */
const BILL_IS_OUT_STATUSES = new Set(['bill_mail_pending', 'bill_sent', 'reminder_sent']);

/** The write-back the Cevi.DB still owes a row in this status, if any. */
function pendingWriteBackFor(
  status: string,
  anmeldestatus: string | null,
  history: readonly SyncHistoryEntry[],
): typeof writeBackAnmeldestatus | undefined {
  if (status === PAID) {
    return needsPaymentWriteBack(anmeldestatus, history) ? writeBackPayment : undefined;
  }
  if (BILL_IS_OUT_STATUSES.has(status) && needsAnmeldestatusWriteBack(anmeldestatus)) {
    return writeBackAnmeldestatus;
  }
  return undefined;
}

/**
 * Below this many active registrations, a large proportional drop says nothing — losing
 * one of two participants is 50% and entirely ordinary.
 */
const MIN_PARTICIPANTS_FOR_DROP_GUARD = 5;

/** A single sync removing more of an event than this is treated as a bad read. */
const MAX_REMOVED_FRACTION_PER_SYNC = 0.5;

/** How long a sync run may hold its lock before it is assumed dead. */
const RUN_LOCK_TTL_SECONDS = 2 * 60 * 60;

/** Cevi.DB keys the answers by the question text, which editors reword, so we match loosely. */
function findAnswer(
  answers: Record<string, string>,
  questionKeywords: string[],
): string | undefined {
  const entry = Object.entries(answers).find(([qText]) =>
    questionKeywords.every((kw) => qText.toLowerCase().includes(kw.toLowerCase())),
  );
  return entry?.[1];
}

function findInvoiceEmail(answers: Record<string, string>): string | null {
  return (
    findAnswer(answers, ['mailadresse', 'rechnung']) ??
    findAnswer(answers, ['e-mail', 'rechnung']) ??
    null
  );
}

/** The "Administrationsangaben » Anmeldestatus" answer, e.g. "erfasst durch AVP". */
function findAnmeldestatus(answers: Record<string, string>): string | null {
  return findAnswer(answers, ['anmeldestatus']) ?? null;
}

/**
 * Brings one bill participant in line with its participation as the Cevi.DB lists it:
 * creates the row on first sight, otherwise records what changed and moves the status.
 * Removal is not decided here, because it needs the whole list of the event.
 *
 * Returns false when the Cevi.DB did not hand out the person or the answers. The row is then
 * left as it was and the summary holds the error: written from a blind read, it would lose
 * its address, its bill e-mail and its Anmeldestatus, and could be written back as invoiced.
 */
async function syncParticipation(
  participation: SyncedExternalParticipant,
  event: BillSettingsEvent,
  hitobitoService: HitobitoServicePort,
  participantRepo: ParticipantRepositoryPort,
  now: string,
  summary: SyncSummary,
  rolePricingPatterns: string[],
  logger: SyncLogger,
): Promise<boolean> {
  if (participation.participantId.length === 0) {
    summary.errors.push(
      `Teilnahme ${participation.participationId} konnte nicht synchronisiert werden: Die Cevi.DB hat die Person dazu nicht geliefert.`,
    );
    return false;
  }

  const roleType = resolveBilledRoleType(participation.roleTypes, rolePricingPatterns);

  // Fetch custom answers for custom questions verification
  let answers: Record<string, string>;
  try {
    answers = await withSpan('syncParticipants:fetchAnswers', async (span) => {
      const answersResult = await hitobitoService.fetchParticipationAnswers(
        participation.eventId,
        participation.participationId,
        event.groupId,
      );
      span.setAttributes({
        'participant.id': participation.participantId,
        'participation.id': participation.participationId,
        'answers.count': Object.keys(answersResult).length,
      });
      return answersResult;
    });
  } catch (error) {
    logger.warn(
      `Could not read the answers of participation ${participation.participationId}: ${error instanceof Error ? error.message : String(error)}`,
    );
    summary.errors.push(
      `Teilnahme ${participation.participationId} konnte nicht synchronisiert werden: Die Antworten aus der Anmeldung liessen sich in der Cevi.DB nicht lesen.`,
    );
    return false;
  }

  // Validate the participant using the verification service component
  const validationResult = await withSpan('syncParticipants:validate', async (span) => {
    await Promise.resolve();
    const input = {
      person: {
        firstName: participation.firstName,
        lastName: participation.lastName,
        nickname: participation.nickname,
        street: participation.street,
        housenumber: participation.housenumber,
        zipCode: participation.zipCode,
        town: participation.town,
        country: participation.country,
        gender: participation.gender,
        birthday: participation.birthday,
      },
      answers,
    };
    const validatedOutput = validateParticipant(input);
    // Which fields are missing is on the span below and on the participant record
    // itself; a `console.log` of it on every invalid registration was debug output
    // that shipped.
    span.setAttributes({
      'participant.id': participation.participantId,
      'participation.id': participation.participationId,
      'validation.isValid': validatedOutput.isValid,
      'validation.missingFields': validatedOutput.missingFields,
    });
    return validatedOutput;
  });

  const invoiceEmail = findInvoiceEmail(answers);
  const anmeldestatus = findAnmeldestatus(answers);

  // Check if this participation already exists
  const existing = await participantRepo.findByParticipationUuid(participation.participationId);

  if (existing === null) {
    // Check if this is a re-added user (same userId+eventId, different participationUuid)
    const previousForUser = await participantRepo.findRemovedParticipant(
      participation.participantId,
      event.eventId,
    );

    const isReAdded = previousForUser !== null;
    const newParticipant = {
      participationUuid: participation.participationId,
      userId: participation.participantId,
      eventId: event.eventId,
      groupId: event.groupId,
      eventName: event.eventName ?? '',
      firstName: participation.firstName,
      lastName: participation.lastName,
      nickname: participation.nickname,
      fullName: participation.fullName,
      roleType,
      enrollmentDate: participation.enrollmentDate,
      street: participation.street ?? null,
      // Empty, not null: null means the house number was never synced, see `isHousenumberBackfill`.
      housenumber: participation.housenumber ?? '',
      zip: participation.zip ?? null,
      zipCode: participation.zipCode ?? null,
      town: participation.town ?? null,
      email: invoiceEmail,
      anmeldestatus,
      birthday: participation.birthday ?? null,
      gender: participation.gender ?? null,
      active: participation.active,
    };

    const isRoleOk = isRoleAllowed(roleType, rolePricingPatterns);
    const isMissing = !validationResult.isValid;
    let finalStatus = isReAdded ? 're_added' : 'new';
    if (!isRoleOk) {
      finalStatus = 'invalid_anmeldeangaben';
    } else if (isMissing) {
      finalStatus = 'pflichtangaben_missing';
    }

    await participantRepo.create({
      ...newParticipant,
      firstSyncDate: now,
      lastSyncDate: now,
      status: finalStatus as never,
      reAddedDate: isReAdded ? now : null,
      missingStammdaten: validationResult.missingStammdaten,
      missingAnmeldeangaben: validationResult.missingAnmeldeangaben,
      syncHistory: [{ date: now, action: isReAdded ? 're_added_detected' : 'first_sync' }],
    });

    if (isReAdded) {
      summary.reAddedCount++;
    } else {
      summary.newCount++;
    }
  } else {
    // Already known → check if properties changed
    const document_ = existing;

    // Reverse state for a write-back that never landed: once a bill has been mailed the
    // Cevi.DB must read "Rechnung gestellt", and once it is paid "definitiv" with the
    // "bezahlt" box ticked. If it does not, the write-back at send or import time failed
    // (or somebody set the answer back), so it is retried once here. The retried value is
    // what the comparison below sees, so a successful retry is not also reported as an
    // incoming change.
    let effectiveAnmeldestatus: string | null = anmeldestatus;
    let wroteAnmeldestatus = false;
    const writeBackEntries: SyncHistoryEntry[] = [];
    const pendingWriteBack = pendingWriteBackFor(
      String(document_.status),
      anmeldestatus,
      (document_.syncHistory as SyncHistoryEntry[] | undefined) ?? [],
    );
    if (pendingWriteBack !== undefined) {
      const writeBack = await pendingWriteBack(
        hitobitoService,
        {
          groupId: event.groupId,
          eventId: event.eventId,
          participationUuid: participation.participationId,
          fullName: participation.fullName,
          anmeldestatus,
        },
        now,
        logger,
      );
      effectiveAnmeldestatus = writeBack.anmeldestatus ?? null;
      wroteAnmeldestatus = writeBack.historyEntries.some(
        (entry) =>
          entry.action === ANMELDESTATUS_WRITTEN_ACTION || entry.action === PAYMENT_WRITTEN_ACTION,
      );
      writeBackEntries.push(...writeBack.historyEntries);
      if (writeBack.error !== undefined) {
        summary.errors.push(writeBack.error);
        // Same reverse state as a missing cookie: only the settings can clear it.
        if (writeBack.cookieInvalid === true) summary.relatedDocuments = ['registrationManagement'];
      }
    }

    const normalize = (val: unknown): string => (typeof val === 'string' ? val : '');
    const hasRoleChanged = normalize(document_.roleType) !== normalize(roleType);
    const hasNameChanged = normalize(document_.fullName) !== normalize(participation.fullName);
    const hasFirstNameChanged =
      normalize(document_.firstName) !== normalize(participation.firstName);
    const hasLastNameChanged = normalize(document_.lastName) !== normalize(participation.lastName);
    const hasNicknameChanged = normalize(document_.nickname) !== normalize(participation.nickname);
    const hasGroupIdChanged = normalize(document_.groupId) !== normalize(event.groupId);
    const hasEventNameChanged = normalize(document_.eventName) !== normalize(event.eventName);

    const hasStreetChanged = normalize(document_.street) !== normalize(participation.street);
    const hasHousenumberChanged =
      normalize(document_.housenumber) !== normalize(participation.housenumber);
    // Only a row whose house number was never synced lacks the string: a sync that finds none in
    // the Cevi.DB stores ''. Filling it in is not a change in the Cevi.DB, so it is written below
    // without marking every waiting row as `updated`, while a number added to '' is a change.
    const isHousenumberBackfill = typeof document_.housenumber !== 'string';
    const hasZipChanged = normalize(document_.zip) !== normalize(participation.zip);
    const hasZipCodeChanged = normalize(document_.zipCode) !== normalize(participation.zipCode);
    const hasTownChanged = normalize(document_.town) !== normalize(participation.town);
    const hasEmailChanged = normalize(document_.email) !== normalize(invoiceEmail);
    // A value this run wrote itself is not an incoming change: counting it would park
    // every billed row for manual review and log a diff of our own making. The
    // `anmeldestatus_written_to_cevidb` entry already records it.
    const hasAnmeldestatusChanged =
      !wroteAnmeldestatus &&
      normalize(document_.anmeldestatus) !== normalize(effectiveAnmeldestatus);
    const hasBirthdayChanged = normalize(document_.birthday) !== normalize(participation.birthday);
    const hasGenderChanged = normalize(document_.gender) !== normalize(participation.gender);
    const hasActiveChanged = Boolean(document_.active) !== Boolean(participation.active);

    const hasMissingStammdatenChanged =
      JSON.stringify(document_.missingStammdaten ?? []) !==
      JSON.stringify(validationResult.missingStammdaten);
    const hasMissingAnmeldeangabenChanged =
      JSON.stringify(document_.missingAnmeldeangaben ?? []) !==
      JSON.stringify(validationResult.missingAnmeldeangaben);

    const isRoleOk = isRoleAllowed(roleType, rolePricingPatterns);
    const isMissing = !validationResult.isValid;

    const diff: Record<string, { from: string; to: string }> = {};
    if (hasRoleChanged)
      diff['roleType'] = {
        from: String(document_.roleType),
        to: roleType,
      };
    if (hasFirstNameChanged)
      diff['firstName'] = {
        from: String(document_.firstName),
        to: participation.firstName,
      };
    if (hasLastNameChanged)
      diff['lastName'] = {
        from: String(document_.lastName),
        to: participation.lastName,
      };
    if (hasNicknameChanged)
      diff['nickname'] = {
        from: String(document_.nickname),
        to: participation.nickname,
      };
    if (hasNameChanged)
      diff['fullName'] = {
        from: String(document_.fullName),
        to: participation.fullName,
      };
    if (hasGroupIdChanged) diff['groupId'] = { from: String(document_.groupId), to: event.groupId };
    if (hasEventNameChanged)
      diff['eventName'] = { from: String(document_.eventName), to: event.eventName ?? '' };
    if (hasStreetChanged)
      diff['street'] = { from: String(document_.street), to: participation.street ?? '' };
    if (hasHousenumberChanged && !isHousenumberBackfill)
      diff['housenumber'] = {
        from: String(document_.housenumber),
        to: participation.housenumber ?? '',
      };
    if (hasZipChanged) diff['zip'] = { from: String(document_.zip), to: participation.zip ?? '' };
    if (hasZipCodeChanged)
      diff['zipCode'] = { from: String(document_.zipCode), to: participation.zipCode ?? '' };
    if (hasTownChanged)
      diff['town'] = { from: String(document_.town), to: participation.town ?? '' };
    if (hasEmailChanged) diff['email'] = { from: String(document_.email), to: invoiceEmail ?? '' };
    if (hasAnmeldestatusChanged)
      diff['anmeldestatus'] = {
        from: String(document_.anmeldestatus),
        to: effectiveAnmeldestatus ?? '',
      };
    if (hasBirthdayChanged)
      diff['birthday'] = { from: String(document_.birthday), to: participation.birthday ?? '' };
    if (hasGenderChanged)
      diff['gender'] = { from: String(document_.gender), to: participation.gender ?? '' };
    if (hasActiveChanged)
      diff['active'] = { from: String(document_.active), to: String(participation.active) };

    // The diff so far is what the Cevi.DB changed; status and validation keys follow below.
    const changedFields = Object.keys(diff);

    // A participation that has already been invoiced is never moved back into the
    // billing queue by a sync — see `resolveSyncStatus` for why.
    const { status: newStatus, reviewReason } = resolveSyncStatus({
      currentStatus: document_.status,
      hasBill: hasRaisedBill(document_),
      isRoleOk,
      isMissingMandatoryData: isMissing,
      changedFields,
    });

    const statusChanged = (document_.status as string) !== newStatus;
    const history = (document_.syncHistory as SyncHistoryEntry[] | undefined) ?? [];

    if (
      changedFields.length > 0 ||
      statusChanged ||
      hasMissingStammdatenChanged ||
      hasMissingAnmeldeangabenChanged ||
      writeBackEntries.length > 0
    ) {
      if (statusChanged) {
        diff['status'] = {
          from: String(document_.status),
          to: newStatus,
        };
      }
      if (hasMissingStammdatenChanged) {
        diff['missingStammdaten'] = {
          from: JSON.stringify(document_.missingStammdaten ?? []),
          to: JSON.stringify(validationResult.missingStammdaten),
        };
      }
      if (hasMissingAnmeldeangabenChanged) {
        diff['missingAnmeldeangaben'] = {
          from: JSON.stringify(document_.missingAnmeldeangaben ?? []),
          to: JSON.stringify(validationResult.missingAnmeldeangaben),
        };
      }

      await participantRepo.update(document_.id, {
        lastSyncDate: now,
        groupId: event.groupId,
        eventName: event.eventName ?? '',
        firstName: participation.firstName,
        lastName: participation.lastName,
        nickname: participation.nickname,
        fullName: participation.fullName,
        roleType,
        status: newStatus,
        street: participation.street ?? null,
        housenumber: participation.housenumber ?? '',
        zip: participation.zip ?? null,
        zipCode: participation.zipCode ?? null,
        town: participation.town ?? null,
        email: invoiceEmail,
        anmeldestatus: effectiveAnmeldestatus,
        birthday: participation.birthday ?? null,
        gender: participation.gender ?? null,
        active: participation.active,
        missingStammdaten: validationResult.missingStammdaten,
        missingAnmeldeangaben: validationResult.missingAnmeldeangaben,
        syncHistory: [
          ...history,
          ...writeBackEntries,
          {
            date: now,
            action:
              newStatus === NEEDS_MANUAL_REVIEW ? 'manual_review_required' : 'participant_updated',
            diff,
            ...(reviewReason === undefined ? {} : { reviewReason }),
          },
        ],
      });
      if (newStatus === NEEDS_MANUAL_REVIEW && statusChanged) summary.needsReviewCount++;
      summary.changedCount++;
    } else {
      await participantRepo.update(document_.id, {
        lastSyncDate: now,
        ...(isHousenumberBackfill ? { housenumber: participation.housenumber ?? '' } : {}),
        syncHistory: [...history, { date: now, action: 'sync_confirmed' }],
      });
      summary.unchangedCount++;
    }
  }
  return true;
}

/**
 * Whether the Cevi.DB confirms that these registrations are gone. The list of the JSON:API
 * is empty for an event the API token may not read, so their absence there is no proof.
 */
async function areDeregistered(
  participationIds: string[],
  event: BillSettingsEvent,
  hitobitoService: HitobitoServicePort,
  logger: SyncLogger,
): Promise<boolean> {
  try {
    const listedIds = await hitobitoService.fetchListedParticipationIds(
      event.groupId,
      event.eventId,
    );
    return participationIds.every((id) => !listedIds.has(id));
  } catch (error) {
    logger.warn(
      `Could not confirm the deregistrations of event ${event.eventId}: ${error instanceof Error ? error.message : String(error)}`,
    );
    return false;
  }
}

/** What to check when the Cevi.DB does not confirm a deregistration. */
const CHECK_EVENT_ACCESS =
  'Bitte prüfen, ob es den Anlass in der Cevi.DB noch gibt und ob der API-Token darauf Zugriff hat.';

/**
 * Synchronizes event participations for a single event using Ports.
 */
async function syncSingleEvent(
  event: BillSettingsEvent,
  hitobitoService: HitobitoServicePort,
  participantRepo: ParticipantRepositoryPort,
  now: string,
  summary: SyncSummary,
  rolePricingPatterns: string[],
  logger: SyncLogger,
): Promise<void> {
  const participations = await hitobitoService.fetchParticipations(event.groupId, event.eventId);
  const fetchedParticipationIds = new Set<string>();
  let unreadableParticipations = 0;

  for (const participation of participations) {
    fetchedParticipationIds.add(participation.participationId);

    const isSynced = await syncParticipation(
      participation,
      event,
      hitobitoService,
      participantRepo,
      now,
      summary,
      rolePricingPatterns,
      logger,
    );
    if (!isSynced) unreadableParticipations++;
  }

  // Detect removed participations (in DB but not in API response)
  const allExistingForEvent = await participantRepo.findActiveForEvent(event.eventId);

  const vanished = allExistingForEvent.filter(
    (document_) => !fetchedParticipationIds.has(document_.participationUuid),
  );

  // Losing most of an event at once is not something a camp does between two syncs, so a
  // removal that large is refused and left for a human, even when the Cevi.DB confirms it.
  const isSuspiciousDrop =
    allExistingForEvent.length >= MIN_PARTICIPANTS_FOR_DROP_GUARD &&
    vanished.length / allExistingForEvent.length > MAX_REMOVED_FRACTION_PER_SYNC;

  // A removal cancels whatever bill the row carries, so it is only drawn from a read that
  // went through cleanly. One participation that could not be read says the Cevi.DB was
  // not answering properly for this event, and the rest of its list is not trusted either.
  if (vanished.length > 0 && unreadableParticipations > 0) {
    summary.errors.push(
      `Anlass ${event.eventId} (${event.eventName ?? '–'}): ${String(vanished.length)} ` +
        'Abmeldungen wurden nicht übernommen, weil nicht alle Anmeldungen gelesen werden konnten.',
    );
    return;
  }

  if (isSuspiciousDrop) {
    throw new Error(
      `Cevi.DB meldet für Anlass ${event.eventId} (${event.eventName}) nur noch ` +
        `${String(participations.length)} von ${String(allExistingForEvent.length)} Anmeldungen. ` +
        `Das sind ${String(vanished.length)} Abmeldungen auf einmal – der Abgleich hat sie nicht ` +
        `übernommen, damit ein unvollständiger Abruf nicht ganze Anlässe leert. Bitte im Cevi.DB prüfen.`,
    );
  }

  const isConfirmed =
    vanished.length === 0 ||
    (await areDeregistered(
      vanished.map((document_) => document_.participationUuid),
      event,
      hitobitoService,
      logger,
    ));
  if (!isConfirmed) {
    summary.errors.push(
      `Anlass ${event.eventId} (${event.eventName ?? '–'}): ${String(vanished.length)} ` +
        `Abmeldungen wurden nicht übernommen, weil die Cevi.DB sie nicht bestätigt hat. ${CHECK_EVENT_ACCESS}`,
    );
    return;
  }

  for (const document_ of vanished) {
    const history = (document_.syncHistory as SyncHistoryEntry[] | undefined) ?? [];
    await participantRepo.update(document_.id, {
      status: 'removed',
      removedDate: now,
      lastSyncDate: now,
      syncHistory: [
        ...history,
        { date: now, action: 'removed_detected', reviewReason: describeRemoval(document_) },
      ],
    });
    summary.removedCount++;
  }
}

/**
 * Why a row the Cevi.DB no longer lists was set to `removed`. For a billed row that is the
 * cancellation of its bill, and the history says which bill and whether it had gone out.
 */
function describeRemoval(participant: {
  status?: string | null;
  invoiceNumber?: string | null;
  billCreatedDate?: string | null;
  billSentDate?: string | null;
}): string {
  const notListed = 'Die Anmeldung ist in der Cevi.DB nicht mehr vorhanden';
  if (!hasRaisedBill(participant)) return `${notListed} und wurde deshalb storniert.`;

  const invoiceNumber = participant.invoiceNumber ?? '';
  const bill = invoiceNumber.trim() === '' ? 'Die Rechnung' : `Die Rechnung ${invoiceNumber}`;
  // The date, not the status: a sent bill parked for manual review has gone out as well.
  const wasSent = (participant.billSentDate ?? '').trim() !== '';
  const removal = `${notListed}. ${bill}${wasSent ? ' war bereits versendet und' : ''} wurde deshalb storniert.`;
  return participant.status === PAID
    ? `${removal} Sie war bereits bezahlt; bitte prüfen, ob die Zahlung zurückerstattet wird.`
    : removal;
}

/**
 * Traced version of syncSingleEvent.
 */
const syncSingleEventTraced = traceFunction('syncParticipants:event', syncSingleEvent, {
  getAttributes: (event) => ({
    'event.id': event.eventId,
    'event.name': event.eventName ?? '',
    'group.id': event.groupId,
  }),
});

function emptySummary(syncDate: string, errors: string[] = []): SyncSummary {
  return {
    newCount: 0,
    removedCount: 0,
    reAddedCount: 0,
    changedCount: 0,
    unchangedCount: 0,
    needsReviewCount: 0,
    syncDate,
    errors,
  };
}

/**
 * Pure Domain Use Case implementation of syncParticipants.
 */
export async function syncParticipantsUseCase(
  participantRepo: ParticipantRepositoryPort,
  hitobitoService: HitobitoServicePort,
  settingsRepo: SettingsPort,
  logger: SyncLogger,
  reporter?: JobProgressReporter,
): Promise<SyncSummary> {
  const now = new Date().toISOString();
  const summary = emptySummary(now);

  // 1. Load bill settings and the events of the Höfe
  const settings = await settingsRepo.getBillSettings();
  const rawEvents: BillSettingsEvent[] = await settingsRepo.getHofEvents();
  const events: BillSettingsEvent[] = [];
  const excludedEvents: BillSettingsEvent[] = [];

  for (const event of rawEvents) {
    if (isAufbauOrAbbaulager(event.eventName)) {
      excludedEvents.push(event);
    } else {
      events.push(event);
    }
  }

  // Deactivate or reconcile existing participants for excluded events (Aufbau- and Abbaulager)
  for (const event of excludedEvents) {
    if (typeof event.eventId !== 'string' || event.eventId.trim() === '') continue;
    const existingForExcluded = await participantRepo.findActiveForEvent(event.eventId);
    for (const document_ of existingForExcluded) {
      // A paid bill stays paid: the money is in, and only a cancellation may move it on.
      if (document_.status === PAID) continue;
      const history = (document_.syncHistory as SyncHistoryEntry[] | undefined) ?? [];
      const hasBill = hasRaisedBill(document_);
      const newStatus = hasBill ? NEEDS_MANUAL_REVIEW : 'removed';
      const action = hasBill ? 'manual_review_required' : 'removed_detected';
      const reviewReason = hasBill
        ? 'Anlass ist ein Aufbau- oder Abbaulager und für die Abrechnung ausgeschlossen, es wurde jedoch bereits eine Rechnung erstellt.'
        : 'Anlass ist ein Aufbau- oder Abbaulager und für die Abrechnung ausgeschlossen.';

      await participantRepo.update(document_.id, {
        status: newStatus,
        ...(hasBill ? {} : { removedDate: now }),
        lastSyncDate: now,
        syncHistory: [
          ...history,
          {
            date: now,
            action,
            reviewReason,
          },
        ],
      });

      if (hasBill) {
        summary.needsReviewCount++;
      } else {
        summary.removedCount++;
      }
    }
  }
  // A role nobody has priced cannot be billed, so the sync flags it rather than letting
  // bill generation fall back to somebody else's price later.
  const rolePricingPatterns = (settings.rolePricing ?? []).map(
    (pricing) => pricing.roleTypePattern,
  );
  if (events.length === 0) {
    summary.errors.push('No events configured on any Hof.');
    summary.relatedDocuments = ['hoefe'];
    return summary;
  }

  // 2. Fetch participations for each event
  const runningSummary = (): Record<string, number> => ({
    newCount: summary.newCount,
    removedCount: summary.removedCount,
    reAddedCount: summary.reAddedCount,
    changedCount: summary.changedCount,
    unchangedCount: summary.unchangedCount,
    needsReviewCount: summary.needsReviewCount,
  });

  for (const [index, event] of events.entries()) {
    // Reported before the event is walked so the operator sees the name of what is
    // currently being fetched, not the one that just finished.
    await reporter?.report({
      processedItems: index,
      totalItems: events.length,
      currentItemName: event.eventName ?? '',
      runningSummary: runningSummary(),
    });

    if (await reporter?.shouldCancel()) {
      summary.cancelled = true;
      logger.info(
        `Sync cancelled by operator after ${String(index)} of ${String(events.length)} events.`,
      );
      break;
    }

    try {
      await syncSingleEventTraced(
        event,
        hitobitoService,
        participantRepo,
        now,
        summary,
        rolePricingPatterns,
        logger,
      );
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      summary.errors.push(`Event ${event.eventId} (${event.eventName ?? '–'}): ${errorMessage}`);
    }
  }

  if (summary.cancelled !== true) {
    await reporter?.report({
      processedItems: events.length,
      totalItems: events.length,
      currentItemName: '',
      runningSummary: runningSummary(),
    });
  }

  logger.info(
    `Sync complete: ${String(summary.newCount)} new, ${String(summary.removedCount)} removed, ${String(summary.reAddedCount)} re-added, ${String(summary.changedCount)} changed, ${String(summary.unchangedCount)} unchanged, ${String(summary.needsReviewCount)} need manual review`,
  );

  return summary;
}

/**
 * Syncs one bill participant against the Cevi.DB, the way the full sync would, without
 * walking every Hof.
 *
 * The event's list is still read whole, because the Cevi.DB returns a participation's
 * person and roles only through it; the answers, which cost one request per participation,
 * are read for this one alone. A participation missing from the list is reported and left
 * as it is: cancelling it on one row's read is the full sync's decision, behind its guards.
 */
export async function syncSingleParticipantUseCase(
  participantId: string,
  participantRepo: ParticipantRepositoryPort,
  hitobitoService: HitobitoServicePort,
  settingsRepo: SettingsPort,
  logger: SyncLogger,
): Promise<SyncSummary> {
  const now = new Date().toISOString();
  const summary = emptySummary(now);

  const participant = await participantRepo.findById(participantId);
  if (participant === null) {
    summary.errors.push('Teilnehmer nicht gefunden.');
    return summary;
  }

  const hofEvents = await settingsRepo.getHofEvents();
  const event = hofEvents.find((hofEvent) => hofEvent.eventId === participant.eventId);
  if (event === undefined) {
    summary.errors.push(
      `Der Anlass ${participant.eventId} ist bei keinem Hof mehr hinterlegt, deshalb kann diese Anmeldung nicht abgeglichen werden.`,
    );
    summary.relatedDocuments = ['hoefe'];
    return summary;
  }
  if (isAufbauOrAbbaulager(event.eventName)) {
    summary.errors.push(
      'Der Anlass ist ein Aufbau- oder Abbaulager und für die Abrechnung ausgeschlossen. Der vollständige Abgleich setzt solche Anmeldungen zurück.',
    );
    return summary;
  }

  const settings = await settingsRepo.getBillSettings();
  const rolePricingPatterns = (settings.rolePricing ?? []).map(
    (pricing) => pricing.roleTypePattern,
  );

  const participations = await hitobitoService.fetchParticipations(event.groupId, event.eventId);
  const participation = participations.find(
    (candidate) => candidate.participationId === participant.participationUuid,
  );

  if (participation === undefined) {
    const isConfirmed = await areDeregistered(
      [participant.participationUuid],
      event,
      hitobitoService,
      logger,
    );
    summary.errors.push(
      isConfirmed
        ? 'Die Anmeldung ist in der Cevi.DB nicht mehr vorhanden. Sie wird beim nächsten vollständigen Abgleich storniert, oder sofort über «Stornieren».'
        : `Die Cevi.DB liefert die Anmeldung nicht, bestätigt aber auch keine Abmeldung. ${CHECK_EVENT_ACCESS}`,
    );
    return summary;
  }

  await syncParticipation(
    participation,
    event,
    hitobitoService,
    participantRepo,
    now,
    summary,
    rolePricingPatterns,
    logger,
  );

  return summary;
}

/**
 * Runs a sync under the run lock, so a full sync and a single-participant sync never write
 * the same row at once: each appends to the row's history from the copy it read.
 */
async function withSyncRunLock(
  payload: Payload,
  owner: string,
  run: () => Promise<SyncSummary>,
  onFinish?: () => Promise<void>,
): Promise<SyncSummary> {
  // Both replicas poll the job queue, so both used to execute the same queued sync at
  // once. They walk the same events and reach `create` for a participation neither has
  // seen yet within milliseconds of each other, so the loser lost to the
  // `participationUuid` unique index and reported the whole event as failed — a run that
  // had in fact synced correctly on the other worker. A second sync then "fixed" it,
  // because by then the row existed and the update path took over.
  //
  // Imported lazily: the adapter reaches Redis, which reads the validated environment at
  // module load, and that would make this module unimportable from a unit test of the
  // pure use case above.
  const { RedisRunLockAdapter } =
    await import('@/features/billing/adapters/redis-run-lock.adapter');
  const { classifyLockConflict } = await import('@/features/billing/ports/run-lock.port');

  const lockResult = await new RedisRunLockAdapter().acquire(
    BillingTaskSlug.SyncParticipants,
    RUN_LOCK_TTL_SECONDS,
    owner,
  );

  if (!lockResult.acquired) {
    const syncDate = new Date().toISOString();

    if (classifyLockConflict(lockResult.heldBy, owner) === 'duplicate-worker') {
      // The same queued job, picked up by both replicas. The worker holding the lock is
      // doing exactly the work that was asked for; this one has nothing to report.
      payload.logger.info(
        `Participant sync for job ${owner} is already running on another worker; skipping this duplicate execution.`,
      );
      return { ...emptySummary(syncDate), duplicate: true };
    }

    payload.logger.warn(
      `Refused to start participant sync for ${owner}: run ${lockResult.heldBy ?? 'unknown'} holds the lock.`,
    );
    return emptySummary(syncDate, [
      'Es läuft bereits ein Abgleich. Bitte warte, bis dieser abgeschlossen ist.',
    ]);
  }

  try {
    return await run();
  } finally {
    await onFinish?.();
    await lockResult.lock.release();
  }
}

/**
 * Backwards compatible syncParticipants wrapper function.
 */
async function syncParticipantsImpl(
  payload: Payload,
  reporter?: JobProgressReporter,
  /** Identifies the run. Queued tasks pass their job id; see `RunLockPort`. */
  runOwner?: string,
): Promise<SyncSummary> {
  return withSyncRunLock(
    payload,
    runOwner ?? `request:${randomUUID()}`,
    async () => {
      const context = await createSyncContext(payload);
      if ('summary' in context) return context.summary;
      return syncParticipantsUseCase(
        context.participantRepo,
        context.hitobitoService,
        context.settingsRepo,
        context.logger,
        reporter,
      );
    },
    // Inside the lock on purpose: only the execution that acquired it owns the progress
    // record, and the keys are scoped by task slug rather than by job.
    async () => {
      await reporter?.finish();
    },
  );
}

async function syncSingleParticipantImpl(
  payload: Payload,
  participantId: string,
): Promise<SyncSummary> {
  return withSyncRunLock(payload, `request:${randomUUID()}`, async () => {
    const context = await createSyncContext(payload);
    if ('summary' in context) return context.summary;
    return syncSingleParticipantUseCase(
      participantId,
      context.participantRepo,
      context.hitobitoService,
      context.settingsRepo,
      context.logger,
    );
  });
}

interface SyncContext {
  participantRepo: ParticipantRepositoryPort;
  hitobitoService: HitobitoServicePort;
  settingsRepo: SettingsPort;
  logger: SyncLogger;
}

/** The adapters a sync reads and writes through, or why it must not start. */
async function createSyncContext(
  payload: Payload,
): Promise<SyncContext | { summary: SyncSummary }> {
  const settingsRepo = new PayloadSettingsAdapter(payload);
  const participantRepo = new PayloadParticipantRepositoryAdapter(payload);

  const regManagement = await settingsRepo.getRegistrationManagement();
  const cookieValue = regManagement.browserCookie;
  const browserCookie =
    typeof cookieValue === 'string' && cookieValue.length > 0 ? cookieValue : '';

  const logger: SyncLogger = {
    info: (m: string): void => payload.logger.info(m),
    warn: (m: string): void => payload.logger.warn(m),
    error: (m: string): void => payload.logger.error(m),
    debug: (m: string): void => payload.logger.debug(m),
  };

  if (browserCookie.trim() === '') {
    const errorMessage =
      'Hitobito browser cookie is missing in the Cevi.DB session settings. Aborting participant sync to prevent data loss.';
    logger.error(errorMessage);
    return {
      summary: {
        ...emptySummary(new Date().toISOString(), [errorMessage]),
        relatedDocuments: ['registrationManagement'],
      },
    };
  }

  const hitobitoService = new HitobitoServiceAdapter(
    {
      baseUrl: HITOBITO_CONFIG.baseUrl,
      apiToken: HITOBITO_CONFIG.apiToken,
      browserCookie,
    },
    logger,
  );

  return { participantRepo, hitobitoService, settingsRepo, logger };
}

/**
 * Traced entry point.
 */
export const syncParticipants = traceFunction('syncParticipants', syncParticipantsImpl, {
  onSuccess: (span, summary) => {
    span.setAttributes({
      'sync.new_count': summary.newCount,
      'sync.removed_count': summary.removedCount,
      'sync.re_added_count': summary.reAddedCount,
      'sync.changed_count': summary.changedCount,
      'sync.unchanged_count': summary.unchangedCount,
      'sync.errors_count': summary.errors.length,
    });
  },
});

/**
 * Traced entry point for syncing one bill participant by its document id.
 */
export const syncSingleParticipant = traceFunction(
  'syncSingleParticipant',
  syncSingleParticipantImpl,
  {
    getAttributes: (_payload, participantId) => ({ 'participant.id': participantId }),
    onSuccess: (span, summary) => {
      span.setAttributes({
        'sync.changed_count': summary.changedCount,
        'sync.unchanged_count': summary.unchangedCount,
        'sync.errors_count': summary.errors.length,
      });
    },
  },
);
