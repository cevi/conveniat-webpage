import prisma from '@/lib/db/prisma';
import { CourseType } from '@/lib/prisma/enums';
import { forceDynamicOnBuild } from '@/utils/is-pre-rendering';
import config from '@payload-config';
import { cacheLife, cacheTag } from 'next/cache';
import { getPayload } from 'payload';

/**
 * What `getCourseStatuses` answers for a block: everything every user gets the same answer to.
 *
 * The per-user fields are gone (#2545): the client computes `isEnrolled` from
 * `getMyEnrollments`, and the detail page reads organiser-ship and the roster from the singular
 * `getCourseStatus`. What remains does not depend on the caller, so the server can cache the
 * whole answer for a few seconds.
 */
export interface CourseStatusShared {
  enrolledCount: number;
  maxParticipants: number | undefined;
  enableEnrolment: boolean | null | undefined;
  hideList: boolean | null | undefined;
  chatId: string | undefined;
}

const getCourseStatusesCached = async (
  courseIds: string[],
): Promise<Record<string, CourseStatusShared>> => {
  'use cache';
  cacheLife('seconds');
  // The enrolment mutations flush `course-statuses` once their transaction commits, and the
  // CMS flushes `collection:camp-schedule-entry` when an editor changes a block.
  cacheTag('payload', 'collection:camp-schedule-entry', 'camp-schedule-entry', 'course-statuses');

  const payload = await getPayload({ config });

  // Batch fetch all courses
  const coursesResult = await payload.find({
    collection: 'camp-schedule-entry',
    where: { id: { in: courseIds } },
    depth: 0,
    limit: courseIds.length,
    // nothing reads `totalDocs`; with pagination on, Payload runs a count query for it
    pagination: false,
    select: {
      participants_max: true,
      enable_enrolment: true,
      hide_participant_list: true,
    },
  });

  const coursesMap = new Map(coursesResult.docs.map((c) => [c.id, c]));

  // Counted in Postgres rather than by loading every enrolment: both queries are answered
  // from the unique index on (courseId, courseType, userId).
  const enrollmentWhere = { courseId: { in: courseIds }, courseType: CourseType.PROGRAM };
  const [enrollmentCounts, courseChats] = await Promise.all([
    prisma.enrollment.groupBy({
      by: ['courseId'],
      where: enrollmentWhere,
      _count: { _all: true },
    }),
    // Batch fetch all course chats
    prisma.chat.findMany({
      where: { courseId: { in: courseIds }, courseType: CourseType.PROGRAM },
      select: { uuid: true, courseId: true },
    }),
  ]);
  const countByCourse = new Map(
    enrollmentCounts.map((group) => [group.courseId, group._count._all]),
  );
  const chatsByCourse = new Map(courseChats.map((c) => [c.courseId, c.uuid]));

  // Build the result map
  const result: Record<string, CourseStatusShared> = {};

  for (const courseId of courseIds) {
    const course = coursesMap.get(courseId);
    if (!course) continue;

    result[courseId] = {
      enrolledCount: countByCourse.get(courseId) ?? 0,
      maxParticipants: course.participants_max ?? undefined,
      enableEnrolment: course.enable_enrolment,
      hideList: course.hide_participant_list,
      chatId: chatsByCourse.get(courseId),
    };
  }

  return result;
};

/**
 * The bulk course statuses of the Programm: one answer for every caller, cached for a few
 * seconds, so that at the peak of an enrolment opening a thousand refetches cost one query.
 * The enrolment mutations (`enrollInCourse`, `switchEnrollment`, `unenrollFromCourse`) flush
 * the `course-statuses` tag after their transaction commits, and an edit in the CMS flushes
 * the `collection:camp-schedule-entry` tag, so the cache never holds a count for longer than
 * the enrolments behind it.
 */
export const getCourseStatuses = async (
  courseIds: string[],
): Promise<Record<string, CourseStatusShared>> => {
  if (await forceDynamicOnBuild()) return {};
  return getCourseStatusesCached(courseIds);
};
