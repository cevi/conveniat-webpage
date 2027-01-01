import {
  canManageCourseEnrolments,
  courseCollectionOf,
} from '@/features/payload-cms/payload-cms/endpoints/course-access';
import { syncCourseChatInTransaction } from '@/features/payload-cms/payload-cms/utils/sync-course-chat';
import { isOverlapping } from '@/features/schedule/utils/time-utils';
import prisma from '@/lib/db/prisma';
import { isCancelled, TAKES_PLACE } from '@/utils/cancelled-entry';
import { formatUserFullName } from '@/utils/format-user-name';
import type { PayloadHandler } from 'payload';

/** Why a person cannot be enrolled by hand. The admin panel puts it into words. */
export type EnrolmentRefusal = 'cancelled' | 'full' | 'shift_conflict' | 'programme_conflict';

/** @param conflict the title of the entry the person is already enrolled in at that time */
const refuseEnrolment = (reason: EnrolmentRefusal, conflict?: string): Response =>
  Response.json({ reason, conflict }, { status: 400 });

/** Brings the group chat of a Programmblock in line; a Schichtleitung opens theirs by hand. */
const syncChatOf = async (
  request: Parameters<PayloadHandler>[0],
  courseId: string,
  courseType: 'SHIFT' | 'PROGRAM',
): Promise<void> => {
  if (courseType === 'SHIFT') return;
  try {
    const entry = await request.payload.findByID({
      collection: 'camp-schedule-entry',
      id: courseId,
      depth: 0,
      locale: 'de',
    });
    await syncCourseChatInTransaction(entry);
  } catch (error) {
    // the enrolment itself is saved, and the next one or the next save of the block catches up
    request.payload.logger.error({
      err: error,
      msg: 'Failed to sync the group chat with a changed enrolment',
      'course.id': courseId,
    });
  }
};

/** Enrols a person in a Schichteinsatz or Programmblock by hand, or takes them out again. */
export const handleParticipantMutation: PayloadHandler = async (request) => {
  try {
    const hasAccess = canManageCourseEnrolments(request, courseCollectionOf(request.url));
    if (!hasAccess) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { url, routeParams, method } = request;
    const courseId = (routeParams as { id?: string }).id;
    if (courseId === undefined || courseId === '') {
      return Response.json({ error: 'Missing course ID' }, { status: 400 });
    }

    let courseType: 'SHIFT' | 'PROGRAM' = 'SHIFT';
    if (typeof url === 'string' && url.includes('camp-schedule-entry')) {
      courseType = 'PROGRAM';
    }

    if (method === 'POST') {
      const body = request.json
        ? ((await request.json()) as { userId?: string })
        : (request as unknown as { data?: { userId?: string } }).data;
      const userId = body?.userId;
      if (userId === undefined || userId === '') {
        return Response.json({ error: 'Missing userId' }, { status: 400 });
      }

      // Pre-flight fallback: Ensure the User exists in Prisma, as sometimes they are only in Mongo.
      try {
        const payloadUser = await request.payload.findByID({
          collection: 'users',
          id: userId,
          depth: 0,
        });

        const formattedName = formatUserFullName(payloadUser.fullName, payloadUser.nickname);

        await prisma.user.upsert({
          where: { uuid: userId },
          update: { name: formattedName },
          create: {
            uuid: userId,
            name: formattedName,
            lastSeen: new Date('1970-01-01T00:00:00Z'),
          },
        });
      } catch {
        return Response.json(
          { error: 'Target user does not exist in the database.' },
          { status: 404 },
        );
      }

      // Conflict validation logic
      const targetCollection = courseType === 'SHIFT' ? 'helper-shifts' : 'camp-schedule-entry';
      let course;
      try {
        course = await request.payload.findByID({
          collection: targetCollection,
          id: courseId,
          depth: 0,
        });
      } catch {
        return Response.json({ error: 'Course not found' }, { status: 404 });
      }
      if (isCancelled(course)) {
        return refuseEnrolment('cancelled');
      }

      // The tRPC enrolment takes the same lock (`enrollInCourse`, `enrollInShift`), so a
      // participant enrolling in the app and an admin adding someone cannot both take the last
      // place. Held until the upsert commits.
      const response = await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${courseId}))`;

        // Check max capacity
        const currentCount = await tx.enrollment.count({
          where: { courseId, courseType, userId: { not: userId } },
        });
        if (
          course.participants_max !== null &&
          course.participants_max !== undefined &&
          currentCount >= course.participants_max
        ) {
          return refuseEnrolment('full');
        }

        // Check time overlap
        const userEnrollments = await tx.enrollment.findMany({
          where: { userId, courseId: { not: courseId } },
        });

        if (userEnrollments.length > 0) {
          const activeShifts = userEnrollments.filter(
            (enrollment) => enrollment.courseType === 'SHIFT',
          );
          const activePrograms = userEnrollments.filter(
            (enrollment) => enrollment.courseType === 'PROGRAM',
          );

          if (activeShifts.length > 0) {
            const otherShifts = await request.payload.find({
              collection: 'helper-shifts',
              where: {
                id: { in: activeShifts.map((enrollment) => enrollment.courseId) },
                ...TAKES_PLACE,
              },
              pagination: false,
              depth: 0,
              select: { timeslot: true, title: true },
            });

            for (const other of otherShifts.docs) {
              if (
                isOverlapping(
                  String(course.timeslot.time),
                  String(course.timeslot.date),
                  String(other.timeslot.time),
                  String(other.timeslot.date),
                )
              ) {
                return refuseEnrolment('shift_conflict', other.title);
              }
            }
          }

          if (activePrograms.length > 0) {
            const otherPrograms = await request.payload.find({
              collection: 'camp-schedule-entry',
              where: {
                id: { in: activePrograms.map((enrollment) => enrollment.courseId) },
                ...TAKES_PLACE,
              },
              pagination: false,
              depth: 0,
              select: { timeslot: true, title: true },
            });

            for (const other of otherPrograms.docs) {
              if (
                isOverlapping(
                  String(course.timeslot.time),
                  String(course.timeslot.date),
                  String(other.timeslot.time),
                  String(other.timeslot.date),
                )
              ) {
                return refuseEnrolment('programme_conflict', other.title);
              }
            }
          }
        }

        // a shift counts for the person's Hof when they are in exactly one; nobody asked a person
        // in several which one, so theirs counts for none
        const mirroredUser =
          courseType === 'SHIFT'
            ? await tx.user.findUnique({ where: { uuid: userId }, select: { hofIds: true } })
            : null;
        const hofIds = mirroredUser?.hofIds ?? [];

        await tx.enrollment.upsert({
          where: {
            courseId_courseType_userId: {
              courseId,
              courseType,
              userId,
            },
          },
          update: {},
          create: {
            courseId,
            userId,
            courseType,
            hofId: hofIds.length === 1 ? (hofIds[0] ?? null) : null,
          },
        });

        return Response.json({ success: true });
      });
      if (response.ok) await syncChatOf(request, courseId, courseType);
      return response;
    }

    if (method === 'DELETE') {
      const searchParameters = new URL(url ?? '', 'http://localhost').searchParams;
      const userId = searchParameters.get('userId');
      if (userId === null || userId === '') {
        return Response.json({ error: 'Missing userId in query parameters' }, { status: 400 });
      }

      await prisma.enrollment.deleteMany({
        where: {
          courseId,
          userId,
          courseType,
        },
      });
      await syncChatOf(request, courseId, courseType);

      return Response.json({ success: true });
    }

    return Response.json({ error: 'Method not allowed' }, { status: 405 });
  } catch (error) {
    request.payload.logger.error({ err: error }, 'Failed to mutate participant');
    return Response.json({ error: 'Internal Server Error' }, { status: 500 });
  }
};
