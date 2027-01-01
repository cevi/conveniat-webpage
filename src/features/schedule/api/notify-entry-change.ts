import {
  COLLECTION_OF,
  describeEntries,
  urlOf,
} from '@/features/schedule/api/send-schedule-reminders';
import { reminderLabels } from '@/features/schedule/constants/reminder-labels';
import { formatCampMoment } from '@/features/schedule/utils/format-camp-moment';
import type { RemindableEntry } from '@/features/schedule/utils/reminder-timing';
import { startOfEntry } from '@/features/schedule/utils/reminder-timing';
import prisma from '@/lib/db/prisma';
import { PushNotificationKind } from '@/lib/prisma/enums';
import { countPushRecipients, enqueuePushNotification } from '@/lib/push/push-queue';
import { groupRecipientsByPushLocale } from '@/lib/push/recipient-locale';
import type { StaticTranslationString } from '@/types/types';
import { isCancelled } from '@/utils/cancelled-entry';
import { getAppShortName } from '@/utils/get-app-short-name';
import { createLogger } from '@/utils/server-logger';
import config from '@payload-config';
import { getPayload } from 'payload';

const logger = createLogger('schedule:entry-change');

const DAY = 24 * 60 * 60 * 1000;

const PUSH = { kind: PushNotificationKind.REMINDER, offSwitch: 'reminders' } as const;

/** What saving a new time slot means for the people of an entry. */
export interface EntryMove {
  /** ISO, the start as it is stored */
  from: string;
  /** ISO, the start it would get */
  to: string;
  /** people with a reminder for the entry, or enrolled in it */
  affected: number;
  /** those of them a push reaches */
  reached: number;
}

/** What cancelling an entry, or taking that back, means for its people. */
export interface EntryCancellation {
  title: string;
  place?: string;
  /** ISO; missing when the time slot cannot be read */
  start?: string;
  /** people with a reminder for the entry, or enrolled in it */
  affected: number;
  /** those of them a push reaches; 0 once the entry has started */
  reached: number;
}

/** What a push about an entry can say, besides reminding of it. */
export type EntryChange = 'moved' | 'cancelled' | 'reinstated' | 'relocated';

const TEXT_OF = {
  moved: reminderLabels.pushMoved,
  cancelled: reminderLabels.pushCancelled,
  reinstated: reminderLabels.pushReinstated,
  relocated: reminderLabels.pushRelocated,
} as const satisfies Record<EntryChange, StaticTranslationString>;

/**
 * The people a change of an entry matters to: everybody who set a reminder, and everybody enrolled.
 * Someone who switched the reminder of their enrolment off still planned to be there.
 */
export const findAffectedUserIds = async ({
  id,
  type,
}: Pick<RemindableEntry, 'id' | 'type'>): Promise<string[]> => {
  const [reminders, enrollments] = await Promise.all([
    prisma.scheduleReminder.findMany({
      where: { entryId: id, enabled: true },
      select: { userId: true },
    }),
    prisma.enrollment.findMany({
      where: { courseId: id, courseType: type },
      select: { userId: true },
    }),
  ]);
  return [...new Set([...reminders, ...enrollments].map(({ userId }) => userId))];
};

const findEntry = async ({
  id,
  type,
}: Pick<RemindableEntry, 'id' | 'type'>): Promise<
  { start: Date | undefined; isCancelled: boolean } | undefined
> => {
  const payload = await getPayload({ config });
  const entry = await payload.findByID({
    collection: COLLECTION_OF[type],
    id,
    depth: 0,
    select: { timeslot: true, cancelledAt: true },
    disableErrors: true,
  });
  return entry === null
    ? undefined
    : { start: startOfEntry(entry.timeslot), isCancelled: isCancelled(entry) };
};

/**
 * What it would mean to save `timeslot` for a stored entry. `undefined` when there is nothing
 * to tell anybody: the start stays the same, cannot be read, or has already passed, or the
 * entry is cancelled.
 */
export const previewEntryMove = async (
  entry: Pick<RemindableEntry, 'id' | 'type'>,
  timeslot: { date: string; time: string },
  now: Date = new Date(),
): Promise<EntryMove | undefined> => {
  const to = startOfEntry(timeslot);
  if (to === undefined || to <= now) return undefined;
  const stored = await findEntry(entry);
  const from = stored?.start;
  if (from === undefined || stored?.isCancelled === true) return undefined;
  if (from.getTime() === to.getTime()) return undefined;

  const recipientUserIds = await findAffectedUserIds(entry);
  return {
    from: from.toISOString(),
    to: to.toISOString(),
    affected: recipientUserIds.length,
    reached: await countPushRecipients({ ...PUSH, recipientUserIds }),
  };
};

/** Whom a new place of a stored entry would be news to; nobody once it has started. */
export const previewEntryRelocation = async (
  entry: Pick<RemindableEntry, 'id' | 'type'>,
  now: Date = new Date(),
): Promise<Pick<EntryMove, 'affected' | 'reached'>> => {
  const stored = await findEntry(entry);
  const start = stored?.start;
  if (start === undefined || start <= now || stored?.isCancelled === true) {
    return { affected: 0, reached: 0 };
  }
  const recipientUserIds = await findAffectedUserIds(entry);
  return {
    affected: recipientUserIds.length,
    reached: await countPushRecipients({ ...PUSH, recipientUserIds }),
  };
};

/** What cancelling a stored entry, or taking that back, would mean. `undefined` when it is gone. */
export const previewEntryCancellation = async (
  { id, type }: Pick<RemindableEntry, 'id' | 'type'>,
  now: Date = new Date(),
): Promise<EntryCancellation | undefined> => {
  const stored = await findEntry({ id, type });
  if (stored === undefined) return undefined;
  const { start } = stored;
  const [descriptions, recipientUserIds] = await Promise.all([
    describeEntries([{ id, type }], 'de'),
    findAffectedUserIds({ id, type }),
  ]);
  const description = descriptions.get(id);
  if (description === undefined) return undefined;
  const isAhead = start !== undefined && start > now;
  return {
    title: description.title,
    ...(description.place !== undefined && { place: description.place }),
    ...(start !== undefined && { start: start.toISOString() }),
    affected: recipientUserIds.length,
    reached: isAhead ? await countPushRecipients({ ...PUSH, recipientUserIds }) : 0,
  };
};

/**
 * Tells everybody with a reminder for an entry, or enrolled in it, that it was moved, cancelled,
 * takes place after all or elsewhere. Only ever called because an editor or an organiser chose to: changing an entry
 * sends nothing by itself.
 *
 * @returns how many people get the push; 0 once the entry has started or is gone, and when what
 * is stored by now says something else
 */
export const notifyEntryChange = async (
  { id, type }: Pick<RemindableEntry, 'id' | 'type'>,
  change: EntryChange,
  now: Date = new Date(),
): Promise<number> => {
  const stored = await findEntry({ id, type });
  const start = stored?.start;
  if (stored === undefined || start === undefined || start <= now) return 0;
  if (stored.isCancelled !== (change === 'cancelled')) return 0;

  const entry: RemindableEntry = { id, type, start };
  const recipientUserIds = await findAffectedUserIds(entry);
  const recipientsByLocale = await groupRecipientsByPushLocale(prisma, recipientUserIds);
  const title = await getAppShortName();
  // the news is old once the entry has started, and a phone that was off for days should not
  // wake up to it
  const expiresAt = new Date(Math.min(start.getTime(), now.getTime() + DAY));

  let notified = 0;
  for (const [locale, localeRecipients] of recipientsByLocale) {
    const descriptions = await describeEntries([entry], locale);
    const description = descriptions.get(id);
    if (description === undefined) return notified;
    const text = TEXT_OF[change][locale]
      .replace('{{title}}', () => description.title)
      .replace('{{start}}', formatCampMoment(start, locale));
    const { people } = await enqueuePushNotification({
      ...PUSH,
      recipientUserIds: localeRecipients,
      title,
      body: description.place === undefined ? text : `${text} · ${description.place}`,
      url: urlOf(entry),
      expiresAt,
    });
    notified += people;
  }

  logger.info('People of a changed entry notified', {
    'schedule.entry.id': id,
    'schedule.entry.type': type,
    'schedule.entry.change': change,
    'push.recipients': recipientUserIds.length,
    'push.recipients_reached': notified,
  });
  return notified;
};
