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
import { getAppShortName } from '@/utils/get-app-short-name';
import { createLogger } from '@/utils/server-logger';
import config from '@payload-config';
import { getPayload } from 'payload';

const logger = createLogger('schedule:moved');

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

/**
 * The people a new start matters to: everybody who set a reminder, and everybody enrolled.
 * Someone who switched the reminder of their enrolment off still planned to be there.
 */
const findAffectedUserIds = async ({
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

const findStart = async ({
  id,
  type,
}: Pick<RemindableEntry, 'id' | 'type'>): Promise<Date | undefined> => {
  const payload = await getPayload({ config });
  const entry = await payload.findByID({
    collection: COLLECTION_OF[type],
    id,
    depth: 0,
    select: { timeslot: true },
    disableErrors: true,
  });
  return entry === null ? undefined : startOfEntry(entry.timeslot);
};

/**
 * What it would mean to save `timeslot` for a stored entry. `undefined` when there is nothing
 * to tell anybody: the start stays the same, cannot be read, or has already passed.
 */
export const previewEntryMove = async (
  entry: Pick<RemindableEntry, 'id' | 'type'>,
  timeslot: { date: string; time: string },
  now: Date = new Date(),
): Promise<EntryMove | undefined> => {
  const to = startOfEntry(timeslot);
  if (to === undefined || to <= now) return undefined;
  const from = await findStart(entry);
  if (from === undefined || from.getTime() === to.getTime()) return undefined;

  const recipientUserIds = await findAffectedUserIds(entry);
  return {
    from: from.toISOString(),
    to: to.toISOString(),
    affected: recipientUserIds.length,
    reached: await countPushRecipients({ ...PUSH, recipientUserIds }),
  };
};

/**
 * Tells everybody with a reminder for an entry, or enrolled in it, when it starts now that it
 * was moved. Only ever called because an editor chose to: moving an entry sends nothing by
 * itself.
 *
 * @returns how many people get the push; 0 once the entry has started or is gone
 */
export const notifyMovedEntry = async (
  { id, type }: Pick<RemindableEntry, 'id' | 'type'>,
  now: Date = new Date(),
): Promise<number> => {
  const start = await findStart({ id, type });
  if (start === undefined || start <= now) return 0;

  const entry: RemindableEntry = { id, type, start };
  const recipientUserIds = await findAffectedUserIds(entry);
  const recipientsByLocale = await groupRecipientsByPushLocale(prisma, recipientUserIds);
  const title = await getAppShortName();
  // "neu 15:00" is wrong once the entry has started, and a phone that was off for days
  // should not wake up to it
  const expiresAt = new Date(Math.min(start.getTime(), now.getTime() + DAY));

  let notified = 0;
  for (const [locale, localeRecipients] of recipientsByLocale) {
    const descriptions = await describeEntries([entry], locale);
    const description = descriptions.get(id);
    if (description === undefined) return notified;
    const text = reminderLabels.pushMoved[locale]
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

  logger.info('People of a moved entry notified', {
    'schedule.entry.id': id,
    'schedule.entry.type': type,
    'push.recipients': recipientUserIds.length,
    'push.recipients_reached': notified,
  });
  return notified;
};
