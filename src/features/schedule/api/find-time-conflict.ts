import { isOverlapping } from '@/features/schedule/utils/time-utils';
import type { PrismaClient } from '@/lib/prisma/client';
import { CourseType } from '@/lib/prisma/enums';
import type { Locale } from '@/types/types';
import { TAKES_PLACE } from '@/utils/cancelled-entry';
import type { Payload } from 'payload';

/** An entry somebody is enrolled in that takes place at the time of the one they want. */
export interface TimeConflict {
  kind: 'workshop' | 'shift';
  title: string;
  id: string;
}

/**
 * Finds a workshop or shift the person is enrolled in that overlaps with `timeslot`.
 *
 * It reads MongoDB, so call it before the transaction that enrols the person: everybody else who
 * wants a place waits for the lock that one takes. Two enrolments of one person at the same moment
 * can miss each other here. Holding the lock would not prevent that, it is per entry.
 *
 * @param options.ignoredIds - the entry the person enrols in and the one they leave for it
 */
export const findTimeConflict = async ({
  prisma,
  payload,
  userId,
  timeslot,
  ignoredIds,
  locale,
}: {
  prisma: Pick<PrismaClient, 'enrollment'>;
  payload: Payload;
  userId: string;
  timeslot: { date: string; time: string };
  ignoredIds: string[];
  locale: Locale;
}): Promise<TimeConflict | undefined> => {
  const enrollments = await prisma.enrollment.findMany({
    where: { userId, courseId: { notIn: ignoredIds } },
    select: { courseId: true, courseType: true },
  });

  const findIn = async (
    kind: TimeConflict['kind'],
    courseType: CourseType,
  ): Promise<TimeConflict | undefined> => {
    const ids = enrollments
      .filter((enrollment) => enrollment.courseType === courseType)
      .map((enrollment) => enrollment.courseId);
    if (ids.length === 0) return undefined;

    const { docs } = await payload.find({
      collection: kind === 'shift' ? 'helper-shifts' : 'camp-schedule-entry',
      where: { id: { in: ids }, ...TAKES_PLACE },
      pagination: false,
      depth: 0,
      locale,
      fallbackLocale: 'de',
      select: { timeslot: true, title: true },
    });
    const other = docs.find((entry) =>
      isOverlapping(timeslot.time, timeslot.date, entry.timeslot.time, entry.timeslot.date),
    );
    return other && { kind, title: other.title, id: other.id };
  };

  const [workshop, shift] = await Promise.all([
    findIn('workshop', CourseType.PROGRAM),
    findIn('shift', CourseType.SHIFT),
  ]);
  return workshop ?? shift;
};
