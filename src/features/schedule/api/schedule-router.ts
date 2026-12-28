import { createNewChat } from '@/features/chat/api/database-interactions/create-new-chat'; // eslint-disable-line import/no-restricted-paths
import {
  getJoinGroupMessagePayload,
  getLeftGroupMessagePayload,
} from '@/features/chat/api/utils/system-message-helpers'; // eslint-disable-line import/no-restricted-paths
import { ensureOrganiserStars } from '@/features/schedule/api/organiser-entries';
import { remindersRouter } from '@/features/schedule/api/reminders-router';
import { legacyTimeConflict, scheduleError } from '@/features/schedule/api/schedule-errors';
import { assertUnenrollmentIsOpen } from '@/features/schedule/api/shift-withdrawal-guard';
import { isOrganiserOf } from '@/features/schedule/utils/organiser-check';
import { isOverlapping } from '@/features/schedule/utils/time-utils';
import { isShiftOver } from '@/features/schedule/utils/unenrollment-deadline';
import { publishMembershipRevoked } from '@/lib/db/publish-membership-revoked';
import {
  ChatMembershipPermission,
  ChatType,
  CourseType,
  MessageEventType,
  MessageType,
} from '@/lib/prisma/enums';
import { MAX_STAR_CHANGES_PER_SYNC } from '@/lib/star-sync';
import { invariantError } from '@/trpc/error-formatter';
import { createTRPCRouter, publicProcedure, trpcBaseProcedure } from '@/trpc/init';
import { databaseTransactionWrapper } from '@/trpc/middleware/database-transaction-wrapper';
import { ensureUserExistsMiddleware } from '@/trpc/middleware/ensure-user-exists';
import { rateLimit } from '@/trpc/middleware/rate-limit';
import { convertLexicalToMarkdown, convertMarkdownToLexical } from '@/utils/markdown-to-lexical';
import { createLogger } from '@/utils/server-logger';
import config from '@payload-config';
import { getPayload } from 'payload';
import { z } from 'zod';

const logger = createLogger('schedule:router');

/** The most course ids `getCourseStatuses` answers in one request. */
const MAX_COURSE_IDS_PER_STATUS_REQUEST = 100;

const enrollInCourseSchema = z.object({
  courseId: z.string(),
});

/** Whether a chat membership manages the chat, as the Schichtleitung does in a shift chat. */
const isLeadPermission = (permission: ChatMembershipPermission): boolean =>
  permission === ChatMembershipPermission.ADMIN || permission === ChatMembershipPermission.OWNER;

/** A Schichtleitung opens the chat of their shift a few times a day, not dozens a minute. */
const shiftChatRateLimit = rateLimit({
  name: 'schedule.openShiftChat',
  limit: 20,
  windowMs: 60_000,
  refuse: () => scheduleError('TOO_MANY_REQUESTS', 'tooManyRosterChanges'),
});

export const scheduleRouter = createTRPCRouter({
  getScheduleEntries: publicProcedure.query(async ({ ctx }) => {
    const { locale } = ctx;
    const { getScheduleEntries } = await import('./get-schedule-entries');
    return getScheduleEntries({}, locale);
  }),

  getById: publicProcedure.input(z.object({ id: z.string() })).query(async ({ input, ctx }) => {
    const { locale } = ctx;
    const { getById } = await import('./get-by-id');
    return getById(input.id, locale);
  }),

  /** The Quartiere of the logged-in user, which the programme opens on. Empty for a guest. */
  getMyQuartiere: publicProcedure.query(async ({ ctx }) => {
    const { getQuartiereOfViewer } = await import('./viewer');
    return getQuartiereOfViewer(ctx.user ?? undefined);
  }),

  /**
   * What a block holds for the people running it. `null` for everybody else, so the detail
   * page shows them no leader tabs at all.
   */
  getLeaderNotes: publicProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ input, ctx }) => {
      // A guest gets the same "nothing" as a participant. A 401 would sign the client out, and
      // the detail page asks this for every block it opens.
      // a query result has to be serialisable
      if (!ctx.user) return null;
      const { getLeaderNotesOfEntry } = await import('./viewer');
      return (await getLeaderNotesOfEntry(ctx.user, input.id, ctx.locale)) ?? null;
    }),

  /**
   * Whether the logged-in user may read the part of a block for Leitende, by the same rule as
   * `getLeaderNotes`. The programme offers the filter "Für Leitende" to them only.
   */
  getLeaderAccess: publicProcedure.query(async ({ ctx }) => {
    if (!ctx.user) return false;
    const { isLeader } = await import('./viewer');
    return isLeader(ctx.user);
  }),

  getHelperShifts: publicProcedure.query(async ({ ctx }) => {
    const { locale, prisma, user } = ctx;
    const { getHelperShifts } = await import('./get-helper-shifts');
    return getHelperShifts({}, locale, { prisma, user });
  }),

  /** A shift the feed hides because it is full still opens from a link, see `getHelperShift`. */
  getHelperShift: publicProcedure
    .input(z.object({ id: z.string().regex(/^[\da-f]{24}$/i) }))
    .query(async ({ ctx, input }) => {
      const { getHelperShift } = await import('./get-helper-shifts');
      // React Query keeps no `undefined`; `null` is a shift that does not exist
      return (await getHelperShift(input.id, ctx.locale)) ?? null;
    }),

  getCourseStatus: publicProcedure.input(enrollInCourseSchema).query(async ({ input, ctx }) => {
    const { prisma, user } = ctx;
    const { courseId } = input;

    const payload = await getPayload({ config });

    // Try to find the course, return null if not found
    let course;
    try {
      course = await payload.findByID({
        collection: 'camp-schedule-entry',
        id: courseId,
        depth: 1,
      });
    } catch {
      // Course not found - return null instead of throwing
      return null;
    }

    const isOrganiser = isOrganiserOf(course.organiser, user?.uuid);
    // see `participants` below for who gets the roster
    const showsRoster = isOrganiser && course.hide_participant_list !== true;

    const enrollmentWhere = { courseId, courseType: CourseType.PROGRAM };
    let enrolledCount: number;
    let isEnrolled: boolean;
    let participants: { uuid: string; name: string }[] = [];
    if (showsRoster) {
      // The count and the names come from one read, so an enrolment in between cannot make
      // the organiser see "5 angemeldet" next to four names.
      const roster = await prisma.enrollment.findMany({
        where: enrollmentWhere,
        select: { user: { select: { uuid: true, name: true } } },
      });
      participants = roster.map((enrollment_) => enrollment_.user);
      enrolledCount = participants.length;
      isEnrolled = participants.some((participant) => participant.uuid === user?.uuid);
    } else {
      // Everybody else gets no names, so nobody else pays for joining `User`.
      const [count, ownEnrollment] = await Promise.all([
        prisma.enrollment.count({ where: enrollmentWhere }),
        user
          ? prisma.enrollment.findFirst({
              where: { ...enrollmentWhere, userId: user.uuid },
              select: { id: true },
            })
          : undefined,
      ]);
      enrolledCount = count;
      isEnrolled = ownEnrollment !== null && ownEnrollment !== undefined;
    }

    // Check if a group chat exists for this course
    const courseChat = await prisma.chat.findFirst({
      where: { courseId, courseType: CourseType.PROGRAM },
      select: { uuid: true },
    });

    return {
      enrolledCount,
      maxParticipants: course.participants_max ?? undefined,
      isEnrolled,
      /**
       * Organiser-ship, not a role: `isAdmin` is the long-standing name for it and stays so the
       * existing consumers (edit rights, the admin actions card) keep working. `isOrganiser` is
       * the honest one - an organiser needs no admin-panel access.
       */
      isAdmin: isOrganiser,
      isOrganiser,
      enableEnrolment: course.enable_enrolment,
      hideList: course.hide_participant_list,
      chatId: courseChat?.uuid,
      /**
       * The roster is for the organisers of the course and nobody else, and they only get it
       * while "Teilnehmerliste ausblenden" is off - with it on, the list stays exclusive to
       * the admin panel, whose export never consults the flag.
       *
       * Both halves are decided here rather than in the UI: a client-side guard would still
       * ship the names in the tRPC response, where any participant could read them straight
       * out of the payload.
       *
       * The flag is compared against `true` rather than `false` because it is a checkbox
       * added after the collection existed, so Payload only materialises it on documents
       * saved since - older courses carry `undefined`, which has to read as its `false`
       * default ("not hidden") rather than withhold the list.
       */
      participants,
      // Markdown versions for editing
      descriptionMarkdown: isOrganiser ? convertLexicalToMarkdown(course.description) : undefined,
      targetGroupMarkdown: isOrganiser ? convertLexicalToMarkdown(course.target_group) : undefined,
    };
  }),

  /**
   * Bulk fetch course statuses for multiple course IDs.
   */
  getCourseStatuses: publicProcedure
    // The client asks in chunks of 40 (`schedule-status-context.tsx`); the bound keeps an
    // anonymous caller from sending the whole collection in one request.
    .input(z.object({ courseIds: z.array(z.string()).max(MAX_COURSE_IDS_PER_STATUS_REQUEST) }))
    .query(async ({ input, ctx }) => {
      const { prisma, user } = ctx;
      const { courseIds } = input;

      if (courseIds.length === 0) {
        return {};
      }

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
          organiser: true,
          participants_max: true,
          enable_enrolment: true,
          hide_participant_list: true,
        },
      });

      const coursesMap = new Map(coursesResult.docs.map((c) => [c.id, c]));

      // Counted in Postgres rather than by loading every enrolment: both queries are answered
      // from the unique index on (courseId, courseType, userId).
      const enrollmentWhere = { courseId: { in: courseIds }, courseType: CourseType.PROGRAM };
      const [enrollmentCounts, ownEnrollments] = await Promise.all([
        prisma.enrollment.groupBy({
          by: ['courseId'],
          where: enrollmentWhere,
          _count: { _all: true },
        }),
        user
          ? prisma.enrollment.findMany({
              where: { ...enrollmentWhere, userId: user.uuid },
              select: { courseId: true },
            })
          : [],
      ]);
      const countByCourse = new Map(
        enrollmentCounts.map((group) => [group.courseId, group._count._all]),
      );
      const ownCourseIds = new Set(ownEnrollments.map((enrollment_) => enrollment_.courseId));

      // Batch fetch all course chats
      const courseChats = await prisma.chat.findMany({
        where: { courseId: { in: courseIds }, courseType: CourseType.PROGRAM },
        select: { uuid: true, courseId: true },
      });
      const chatsByCourse = new Map(courseChats.map((c) => [c.courseId, c.uuid]));

      // Build the result map
      const result: Record<
        string,
        {
          enrolledCount: number;
          maxParticipants: number | undefined;
          isEnrolled: boolean;
          isAdmin: boolean;
          isOrganiser: boolean;
          enableEnrolment: boolean | null | undefined;
          hideList: boolean | null | undefined;
          chatId: string | undefined;
        }
      > = {};

      for (const courseId of courseIds) {
        const course = coursesMap.get(courseId);
        if (!course) continue;

        const isOrganiser = isOrganiserOf(course.organiser, user?.uuid);

        result[courseId] = {
          enrolledCount: countByCourse.get(courseId) ?? 0,
          maxParticipants: course.participants_max ?? undefined,
          isEnrolled: ownCourseIds.has(courseId),
          isAdmin: isOrganiser,
          isOrganiser,
          enableEnrolment: course.enable_enrolment,
          hideList: course.hide_participant_list,
          chatId: chatsByCourse.get(courseId),
        };
      }

      return result;
    }),

  getMyEnrollments: publicProcedure.query(async ({ ctx }) => {
    const { user, prisma } = ctx;
    if (!user) return [];

    const enrollments = await prisma.enrollment.findMany({
      where: { userId: user.uuid, courseType: CourseType.PROGRAM },
      select: { courseId: true },
    });
    return enrollments.map((enrollment_) => enrollment_.courseId);
  }),

  enrollInCourse: trpcBaseProcedure
    .input(enrollInCourseSchema)
    .use(ensureUserExistsMiddleware)
    .use(databaseTransactionWrapper)
    .mutation(async ({ input, ctx }) => {
      const { user, prisma } = ctx;

      const { courseId } = input;

      const payload = await getPayload({ config });
      const course = await payload.findByID({
        collection: 'camp-schedule-entry',
        id: courseId,
        depth: 0,
      });

      // Check if user is an organizer of this course
      const isOrganiser = isOrganiserOf(course.organiser, user.uuid);

      if (course.enable_enrolment === false) {
        throw scheduleError('BAD_REQUEST', 'workshopEnrolmentClosed');
      }

      if (isShiftOver(course.timeslot)) {
        throw scheduleError('BAD_REQUEST', 'workshopOver');
      }

      // Acquire advisory lock to prevent race condition when checking/updating capacity
      // This ensures only one enrollment can be processed at a time for this course
      await prisma.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${courseId}))`;

      // Check capacity
      const currentCount = await prisma.enrollment.count({ where: { courseId } });
      if (
        course.participants_max !== null &&
        course.participants_max !== undefined &&
        currentCount >= course.participants_max
      ) {
        throw scheduleError('BAD_REQUEST', 'workshopFull');
      }

      // Check conflicts against other workshops (PROGRAM)
      const userEnrollments = await prisma.enrollment.findMany({
        where: { userId: user.uuid, courseType: CourseType.PROGRAM },
      });

      if (userEnrollments.length > 0) {
        const otherCourses = await payload.find({
          collection: 'camp-schedule-entry',
          where: {
            id: { in: userEnrollments.map((enrollment_) => enrollment_.courseId) },
          },
          pagination: false,
          depth: 0,
          select: { timeslot: true, title: true },
        });

        for (const other of otherCourses.docs) {
          if (
            isOverlapping(
              course.timeslot.time,
              course.timeslot.date,
              other.timeslot.time,
              other.timeslot.date,
            )
          ) {
            throw scheduleError(
              'CONFLICT',
              'timeConflict',
              { kind: 'workshop', title: other.title, id: other.id },
              legacyTimeConflict('workshop', other.title, other.id),
            );
          }
        }
      }

      // Cross-collection: also check against enrolled shifts (SHIFT)
      const userShiftEnrollments = await prisma.enrollment.findMany({
        where: { userId: user.uuid, courseType: CourseType.SHIFT },
      });

      if (userShiftEnrollments.length > 0) {
        const otherShifts = await payload.find({
          collection: 'helper-shifts',
          where: {
            id: { in: userShiftEnrollments.map((enrollment_) => enrollment_.courseId) },
          },
          pagination: false,
          depth: 0,
          select: { timeslot: true, title: true },
        });

        for (const other of otherShifts.docs) {
          if (
            isOverlapping(
              course.timeslot.time,
              course.timeslot.date,
              String(other.timeslot.time),
              String(other.timeslot.date),
            )
          ) {
            throw scheduleError(
              'CONFLICT',
              'timeConflict',
              { kind: 'shift', title: String(other.title), id: String(other.id) },
              legacyTimeConflict('shift', String(other.title), String(other.id)),
            );
          }
        }
      }

      await prisma.enrollment.create({
        data: { userId: user.uuid, courseId, courseType: CourseType.PROGRAM },
      });

      // Add user to course group chat if it exists
      const courseChat = await prisma.chat.findFirst({
        where: { courseId, courseType: CourseType.PROGRAM },
        select: { uuid: true },
      });

      if (courseChat) {
        // Check if user is already a member (e.g., organizer)
        const existingMembership = await prisma.chatMembership.findUnique({
          where: {
            userId_chatId: {
              userId: user.uuid,
              chatId: courseChat.uuid,
            },
          },
        });

        if (!existingMembership) {
          // Add as ADMIN if organizer, otherwise GUEST
          await prisma.chatMembership.create({
            data: {
              userId: user.uuid,
              chatId: courseChat.uuid,
              chatPermission: isOrganiser
                ? ChatMembershipPermission.ADMIN
                : ChatMembershipPermission.GUEST,
            },
          });

          // Create system message for joining
          await prisma.message.create({
            data: {
              chatId: courseChat.uuid,
              type: MessageType.SYSTEM_MSG,
              contentVersions: {
                create: [{ payload: getJoinGroupMessagePayload(user.name) }],
              },
              messageEvents: {
                create: [{ type: MessageEventType.CREATED }, { type: MessageEventType.STORED }],
              },
            },
          });

          // Update chat lastUpdate
          await prisma.chat.update({
            where: { uuid: courseChat.uuid },
            data: { lastUpdate: new Date() },
          });
        }
      }

      return { success: true };
    }),

  /**
   * Switch enrollment from one course to another in a single transaction.
   * This unenrolls from the old course and enrolls in the new course atomically.
   */
  switchEnrollment: trpcBaseProcedure
    .input(
      z.object({
        fromCourseId: z.string(),
        toCourseId: z.string(),
        fromCourseType: z.enum(['workshop', 'shift']).optional().default('workshop'),
      }),
    )
    .use(ensureUserExistsMiddleware)
    .use(databaseTransactionWrapper)
    .mutation(async ({ input, ctx }) => {
      const { user, prisma } = ctx;

      const { fromCourseId, toCourseId, fromCourseType } = input;

      const payload = await getPayload({ config });

      // Fetch both courses with depth: 0 for consistent organizer ID checking
      const [fromCourse, toCourse] = await Promise.all([
        payload.findByID({
          collection: fromCourseType === 'shift' ? 'helper-shifts' : 'camp-schedule-entry',
          id: fromCourseId,
          depth: 0,
        }),
        payload.findByID({
          collection: 'camp-schedule-entry',
          id: toCourseId,
          depth: 0,
        }),
      ]);

      // Check if user is an organizer of each course
      const fromOrganisers =
        fromCourseType === 'workshop' && 'organiser' in fromCourse
          ? ((fromCourse.organiser ?? []) as string[])
          : [];
      const toOrganisers = (toCourse.organiser ?? []) as string[];
      const isFromOrganiser = fromOrganisers.includes(user.uuid);
      const isToOrganiser = toOrganisers.includes(user.uuid);

      // Verify user is enrolled in the from course
      const existingEnrollment = await prisma.enrollment.findFirst({
        where: {
          courseId: fromCourseId,
          userId: user.uuid,
        },
      });

      if (!existingEnrollment) {
        throw scheduleError('BAD_REQUEST', 'notEnrolledInSource');
      }

      // Switching away from a shift is a withdrawal from it, so it closes at the same moment.
      if (fromCourseType === 'shift') {
        assertUnenrollmentIsOpen(fromCourse);
      }

      // Verify enrollment is enabled for the target course
      if (toCourse.enable_enrolment === false) {
        throw scheduleError('BAD_REQUEST', 'workshopEnrolmentClosed');
      }

      if (isShiftOver(toCourse.timeslot)) {
        throw scheduleError('BAD_REQUEST', 'workshopOver');
      }

      // Acquire advisory lock to prevent race condition when checking/updating capacity
      // This ensures only one enrollment can be processed at a time for the target course
      await prisma.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${toCourseId}))`;

      // Check capacity of target course
      const currentCount = await prisma.enrollment.count({ where: { courseId: toCourseId } });
      if (
        toCourse.participants_max !== null &&
        toCourse.participants_max !== undefined &&
        currentCount >= toCourse.participants_max
      ) {
        throw scheduleError('BAD_REQUEST', 'workshopFull');
      }

      // Note: We don't verify overlap here - the client is calling this endpoint
      // because it received a time conflict error, so we trust the switch is intentional.

      // Check for other conflicts (excluding the course we're switching from).
      // Split by courseType so we query the correct Payload collection for each.
      const [remainingProgramEnrollments, remainingShiftEnrollments] = await Promise.all([
        prisma.enrollment.findMany({
          where: {
            userId: user.uuid,
            courseType: CourseType.PROGRAM,
            NOT: { courseId: fromCourseId },
          },
        }),
        prisma.enrollment.findMany({
          where: {
            userId: user.uuid,
            courseType: CourseType.SHIFT,
            NOT: { courseId: fromCourseId },
          },
        }),
      ]);

      // Check PROGRAM enrollments against camp-schedule-entry
      if (remainingProgramEnrollments.length > 0) {
        const otherCourses = await payload.find({
          collection: 'camp-schedule-entry',
          where: {
            id: { in: remainingProgramEnrollments.map((event_) => event_.courseId) },
          },
          pagination: false,
          depth: 0,
          select: { timeslot: true, title: true },
        });

        for (const other of otherCourses.docs) {
          if (
            isOverlapping(
              toCourse.timeslot.time,
              toCourse.timeslot.date,
              other.timeslot.time,
              other.timeslot.date,
            )
          ) {
            throw scheduleError(
              'CONFLICT',
              'timeConflict',
              { kind: 'workshop', title: other.title, id: other.id },
              legacyTimeConflict('workshop', other.title, other.id),
            );
          }
        }
      }

      // Check SHIFT enrollments against helper-shifts
      if (remainingShiftEnrollments.length > 0) {
        const otherShifts = await payload.find({
          collection: 'helper-shifts',
          where: {
            id: { in: remainingShiftEnrollments.map((event_) => event_.courseId) },
          },
          pagination: false,
          depth: 0,
          select: { timeslot: true, title: true },
        });

        for (const other of otherShifts.docs) {
          if (
            isOverlapping(
              toCourse.timeslot.time,
              toCourse.timeslot.date,
              String(other.timeslot.time),
              String(other.timeslot.date),
            )
          ) {
            throw scheduleError(
              'CONFLICT',
              'timeConflict',
              { kind: 'shift', title: String(other.title), id: String(other.id) },
              legacyTimeConflict('shift', String(other.title), String(other.id)),
            );
          }
        }
      }

      // Perform the switch atomically
      await prisma.enrollment.delete({
        where: {
          courseId_courseType_userId: {
            courseId: fromCourseId,
            courseType: fromCourseType === 'shift' ? CourseType.SHIFT : CourseType.PROGRAM,
            userId: user.uuid,
          },
        },
      });

      await prisma.enrollment.create({
        data: { userId: user.uuid, courseId: toCourseId, courseType: CourseType.PROGRAM },
      });

      // Handle chat membership changes
      // Remove from old course chat if exists
      const fromCourseChat = await prisma.chat.findFirst({
        where: { courseId: fromCourseId, courseType: CourseType.PROGRAM },
        select: { uuid: true },
      });

      if (fromCourseChat) {
        const fromMembership = await prisma.chatMembership.findUnique({
          where: {
            userId_chatId: {
              userId: user.uuid,
              chatId: fromCourseChat.uuid,
            },
          },
        });

        if (
          fromMembership && // Only remove if user is NOT an organizer of the old course
          !isFromOrganiser
        ) {
          await prisma.chatMembership.delete({
            where: {
              userId_chatId: {
                userId: user.uuid,
                chatId: fromCourseChat.uuid,
              },
            },
          });
          ctx.afterTransactionCommit(() => {
            void publishMembershipRevoked(user.uuid, fromCourseChat.uuid, user.uuid);
          });

          await prisma.message.create({
            data: {
              chatId: fromCourseChat.uuid,
              type: MessageType.SYSTEM_MSG,
              contentVersions: {
                create: [{ payload: getLeftGroupMessagePayload(user.name) }],
              },
              messageEvents: {
                create: [{ type: MessageEventType.CREATED }, { type: MessageEventType.STORED }],
              },
            },
          });

          await prisma.chat.update({
            where: { uuid: fromCourseChat.uuid },
            data: { lastUpdate: new Date() },
          });
        }
      }

      // Add to new course chat if exists
      const toCourseChat = await prisma.chat.findFirst({
        where: { courseId: toCourseId, courseType: CourseType.PROGRAM },
        select: { uuid: true },
      });

      if (toCourseChat) {
        const toMembership = await prisma.chatMembership.findUnique({
          where: {
            userId_chatId: {
              userId: user.uuid,
              chatId: toCourseChat.uuid,
            },
          },
        });

        if (!toMembership) {
          // Add as ADMIN if organizer, otherwise GUEST
          await prisma.chatMembership.create({
            data: {
              userId: user.uuid,
              chatId: toCourseChat.uuid,
              chatPermission: isToOrganiser
                ? ChatMembershipPermission.ADMIN
                : ChatMembershipPermission.GUEST,
            },
          });

          await prisma.message.create({
            data: {
              chatId: toCourseChat.uuid,
              type: MessageType.SYSTEM_MSG,
              contentVersions: {
                create: [{ payload: getJoinGroupMessagePayload(user.name) }],
              },
              messageEvents: {
                create: [{ type: MessageEventType.CREATED }, { type: MessageEventType.STORED }],
              },
            },
          });

          await prisma.chat.update({
            where: { uuid: toCourseChat.uuid },
            data: { lastUpdate: new Date() },
          });
        }
      }

      return {
        success: true,
        switchedFrom: fromCourse.title,
        switchedTo: toCourse.title,
      };
    }),

  unenrollFromCourse: trpcBaseProcedure
    .input(enrollInCourseSchema)
    .use(ensureUserExistsMiddleware)
    .use(databaseTransactionWrapper)
    .mutation(async ({ input, ctx }) => {
      const { user, prisma } = ctx;

      const { courseId } = input;

      // Only ever a workshop: a shift enrolment has a withdrawal deadline, and the one way out of
      // it is `shifts.unenrollFromShift`, which checks that deadline.
      await prisma.enrollment.deleteMany({
        where: { userId: user.uuid, courseId, courseType: CourseType.PROGRAM },
      });

      // Remove user from course group chat if it exists
      const courseChat = await prisma.chat.findFirst({
        where: { courseId, courseType: CourseType.PROGRAM },
        select: { uuid: true },
      });

      if (courseChat) {
        const payload = await getPayload({ config });
        const course = await payload.findByID({
          collection: 'camp-schedule-entry',
          id: courseId,
          depth: 0,
        });
        const organisers = (course.organiser ?? []) as string[];

        // Check if user is a member
        const membership = await prisma.chatMembership.findUnique({
          where: {
            userId_chatId: {
              userId: user.uuid,
              chatId: courseChat.uuid,
            },
          },
        });

        if (membership && !organisers.includes(user.uuid)) {
          // Remove membership
          await prisma.chatMembership.delete({
            where: {
              userId_chatId: {
                userId: user.uuid,
                chatId: courseChat.uuid,
              },
            },
          });
          ctx.afterTransactionCommit(() => {
            void publishMembershipRevoked(user.uuid, courseChat.uuid, user.uuid);
          });

          // Create system message for leaving
          await prisma.message.create({
            data: {
              chatId: courseChat.uuid,
              type: MessageType.SYSTEM_MSG,
              contentVersions: {
                create: [{ payload: getLeftGroupMessagePayload(user.name) }],
              },
              messageEvents: {
                create: [{ type: MessageEventType.CREATED }, { type: MessageEventType.STORED }],
              },
            },
          });

          // Update chat lastUpdate
          await prisma.chat.update({
            where: { uuid: courseChat.uuid },
            data: { lastUpdate: new Date() },
          });
        }
      }

      return { success: true };
    }),

  updateCourseDetails: trpcBaseProcedure
    .input(
      z.object({
        courseId: z.string(),
        description: z.string().optional(),
        targetGroup: z.string().optional(),
        maxParticipants: z.number().optional(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const { user, prisma } = ctx;

      const payload = await getPayload({ config });

      const course = await payload.findByID({
        collection: 'camp-schedule-entry',
        id: input.courseId,
        depth: 0,
      });

      const organisers = (course.organiser ?? []) as string[];
      if (!organisers.includes(user.uuid)) {
        throw scheduleError('FORBIDDEN', 'onlyOrganisersEdit');
      }

      // Validate maxParticipants
      if (input.maxParticipants !== undefined) {
        const currentCount = await prisma.enrollment.count({ where: { courseId: input.courseId } });
        if (input.maxParticipants < currentCount) {
          throw scheduleError('BAD_REQUEST', 'maxBelowEnrolled');
        }
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const updateData: Record<string, any> = {};
      if (input.description !== undefined) {
        updateData['description'] = convertMarkdownToLexical(input.description);
      }
      if (input.targetGroup !== undefined) {
        updateData['target_group'] = convertMarkdownToLexical(input.targetGroup);
      }
      if (input.maxParticipants !== undefined) {
        updateData['participants_max'] = input.maxParticipants;
      }

      await payload.update({
        collection: 'camp-schedule-entry',
        id: input.courseId,
        data: updateData,
      });

      return { success: true };
    }),

  createWorkshopChat: trpcBaseProcedure
    .input(z.object({ courseId: z.string(), chatName: z.string() }))
    .use(databaseTransactionWrapper)
    .mutation(async ({ input, ctx }) => {
      const { user, prisma, locale } = ctx;

      const payload = await getPayload({ config });

      const course = await payload.findByID({
        collection: 'camp-schedule-entry',
        id: input.courseId,
        depth: 0,
      });

      const organisers = (course.organiser ?? []) as string[];
      if (!organisers.includes(user.uuid)) {
        throw scheduleError('FORBIDDEN', 'onlyOrganisersChat');
      }

      // Check if a chat already exists for this course
      const existingChat = await prisma.chat.findFirst({
        where: { courseId: input.courseId, courseType: CourseType.PROGRAM },
        select: { uuid: true },
      });

      if (existingChat) {
        return { chatId: existingChat.uuid };
      }

      const enrollments = await prisma.enrollment.findMany({
        where: { courseId: input.courseId },
        select: { userId: true },
      });

      // Filter out the current user from enrollments - they will be added as OWNER
      const enrolledMemberIds = enrollments
        .filter((enrollment_) => enrollment_.userId !== user.uuid)
        .map((enrollment_) => enrollment_.userId);

      // Get other organizers (not the current user) to add as ADMIN
      const otherOrganisers = organisers.filter((orgId) => orgId !== user.uuid);

      // Create the chat with COURSE_GROUP type
      const chat = await createNewChat(input.chatName, locale, user, [], prisma, {
        courseId: input.courseId,
        chatType: ChatType.COURSE_GROUP,
        afterCommit: ctx.afterTransactionCommit,
      });

      // Add other organizers as ADMIN
      for (const orgId of otherOrganisers) {
        await prisma.chatMembership.create({
          data: {
            userId: orgId,
            chatId: chat.uuid,
            chatPermission: ChatMembershipPermission.ADMIN,
          },
        });
      }

      // Add enrolled users as GUEST (can read but not send messages by default)
      await prisma.chatMembership.createMany({
        data: enrolledMemberIds.map((id) => ({
          userId: id,
          chatId: chat.uuid,
          chatPermission: ChatMembershipPermission.GUEST,
        })),
        skipDuplicates: true,
      });

      return { chatId: chat.uuid };
    }),

  /**
   * Opens the group chat of a Schichteinsatz for its Schichtleitung, creating it the first time.
   * Each time it brings the members in line with the roster: the Schichtleitung as admins, whoever
   * is enrolled as guests, and a guest who withdrew since leaves. The roster changes all through
   * the shift's planning, and keeping the chat in step on every enrolment would tie three routers
   * to it; the Schichtleitung opens it when they want to write to everybody, which is when it has
   * to be right.
   */
  openShiftChat: trpcBaseProcedure
    .input(z.object({ shiftId: z.string(), chatName: z.string().max(200) }))
    .use(shiftChatRateLimit)
    .use(databaseTransactionWrapper)
    .mutation(async ({ input, ctx }) => {
      const { user, prisma, locale } = ctx;
      const payload = await getPayload({ config });
      const shift = await payload.findByID({
        collection: 'helper-shifts',
        id: input.shiftId,
        depth: 0,
      });
      const organisers = (shift.organiser ?? []).map((entry) =>
        typeof entry === 'string' ? entry : entry.id,
      );
      if (!organisers.includes(user.uuid)) {
        throw scheduleError('FORBIDDEN', 'onlyOrganisersChat');
      }
      if (shift.hide_participant_list === true) {
        // a hidden roster offers no chat in our client, and its members would read the list
        throw invariantError('FORBIDDEN', 'The roster of this shift is hidden');
      }

      const existing = await prisma.chat.findFirst({
        where: { courseId: input.shiftId, courseType: CourseType.SHIFT },
        select: { uuid: true },
      });
      let chatId = existing?.uuid;
      if (chatId === undefined) {
        const created = await createNewChat(input.chatName, locale, user, [], prisma, {
          courseId: input.shiftId,
          courseType: CourseType.SHIFT,
          chatType: ChatType.COURSE_GROUP,
          afterCommit: ctx.afterTransactionCommit,
        });
        chatId = created.uuid;
      }

      const [enrolments, memberships] = await Promise.all([
        prisma.enrollment.findMany({
          where: { courseId: input.shiftId, courseType: CourseType.SHIFT },
          select: { userId: true },
        }),
        prisma.chatMembership.findMany({
          where: { chatId },
          select: { userId: true, chatPermission: true },
        }),
      ]);
      const enrolled = new Set(enrolments.map((enrolment) => enrolment.userId));
      const leads = new Set(organisers);
      const members = new Set(memberships.map((membership) => membership.userId));

      await prisma.chatMembership.createMany({
        data: [
          ...organisers
            .filter((id) => !members.has(id))
            .map((id) => ({ userId: id, chatId, chatPermission: ChatMembershipPermission.ADMIN })),
          ...[...enrolled]
            .filter((id) => !members.has(id) && !leads.has(id))
            .map((id) => ({ userId: id, chatId, chatPermission: ChatMembershipPermission.GUEST })),
        ],
        skipDuplicates: true,
      });
      // the planners change the Schichtleitung: a new one who was a helper leads now, a former
      // one still enrolled is a helper again, and one who is neither leaves
      const promoted = memberships.filter(
        (membership) =>
          leads.has(membership.userId) && !isLeadPermission(membership.chatPermission),
      );
      const demoted = memberships.filter(
        (membership) =>
          !leads.has(membership.userId) &&
          isLeadPermission(membership.chatPermission) &&
          enrolled.has(membership.userId),
      );
      if (promoted.length > 0) {
        await prisma.chatMembership.updateMany({
          where: { chatId, userId: { in: promoted.map((membership) => membership.userId) } },
          data: { chatPermission: ChatMembershipPermission.ADMIN },
        });
      }
      if (demoted.length > 0) {
        await prisma.chatMembership.updateMany({
          where: { chatId, userId: { in: demoted.map((membership) => membership.userId) } },
          data: { chatPermission: ChatMembershipPermission.GUEST },
        });
      }
      const gone = memberships.filter(
        (membership) =>
          !leads.has(membership.userId) &&
          !enrolled.has(membership.userId) &&
          membership.chatPermission !== ChatMembershipPermission.MEMBER,
      );
      if (gone.length > 0) {
        await prisma.chatMembership.deleteMany({
          where: { chatId, userId: { in: gone.map((membership) => membership.userId) } },
        });
        ctx.afterTransactionCommit(() => {
          for (const membership of gone) {
            void publishMembershipRevoked(membership.userId, chatId, user.uuid);
          }
        });
      }

      return { chatId };
    }),

  reminders: remindersRouter,

  star: createTRPCRouter({
    /**
     * Superseded by `updateStars`. Flips whatever the database holds, so it stores the opposite of what the user
     * chose whenever the device and the database disagree. The client uses `updateStars`; this
     * stays for bundles a service worker still serves from before it.
     */
    toggleStar: trpcBaseProcedure
      .input(
        z.object({
          courseId: z.string(),
        }),
      )
      .use(ensureUserExistsMiddleware)
      .mutation(async ({ input, ctx }) => {
        const { user, prisma } = ctx;
        const { courseId } = input;

        try {
          const existingStar = await prisma.star.findUnique({
            where: {
              courseId_userId_courseType: {
                courseId,
                userId: user.uuid,
                courseType: CourseType.PROGRAM,
              },
            },
          });

          if (existingStar) {
            await prisma.star.delete({
              where: {
                id: existingStar.id,
              },
            });
            return { starred: false };
          }

          await prisma.star.create({
            data: {
              courseId,
              userId: user.uuid,
              courseType: CourseType.PROGRAM,
            },
          });
          return { starred: true };
        } catch (error) {
          logger.warn('Could not toggle the star', { error, 'course.id': courseId });
          return { starred: false };
        }
      }),

    getMyStars: trpcBaseProcedure.query(async ({ ctx }) => {
      const { user, prisma } = ctx;

      try {
        const stars = await prisma.star.findMany({
          where: {
            userId: user.uuid,
          },
          select: {
            courseId: true,
          },
        });
        return stars.map((s: { courseId: string }) => s.courseId);
      } catch (error) {
        logger.warn('Could not query the stars', { error, 'user.id': user.uuid });
        return [];
      }
    }),

    /**
     * Applies the star changes a device made since its last sync and returns every star of the
     * user, which the device then takes over as its own.
     *
     * A change says what the star is now, not that it flipped, so replaying one after a lost
     * response or from a second device stores the same thing twice. Removals are sent like
     * additions: a device that unstarred offline tells the database so on its next sync, instead
     * of getting the star back from it.
     *
     * A database failure throws instead of answering with the device's own list: the device
     * replaces its synced stars with the answer, so a made-up one would lose stars.
     */
    updateStars: trpcBaseProcedure
      .input(
        z.object({
          changes: z
            .array(z.object({ courseId: z.string(), starred: z.boolean() }))
            .max(MAX_STAR_CHANGES_PER_SYNC),
        }),
      )
      .use(ensureUserExistsMiddleware)
      .mutation(async ({ input, ctx }) => {
        const { user, prisma } = ctx;
        const added = input.changes.filter((change) => change.starred).map((c) => c.courseId);
        const removed = input.changes.filter((change) => !change.starred).map((c) => c.courseId);

        if (added.length > 0) {
          await prisma.star.createMany({
            data: added.map((courseId) => ({
              courseId,
              userId: user.uuid,
              courseType: CourseType.PROGRAM,
            })),
            skipDuplicates: true,
          });
        }
        if (removed.length > 0) {
          await prisma.star.deleteMany({
            where: { userId: user.uuid, courseId: { in: removed } },
          });
        }

        // organisers get their own blocks starred for them, see `ensureOrganiserStars`
        await ensureOrganiserStars(prisma, user.uuid);

        const allStars = await prisma.star.findMany({
          where: { userId: user.uuid },
          select: { courseId: true },
        });
        return allStars.map((star) => star.courseId);
      }),

    /**
     * Superseded by `updateStars`. Only ever adds, so a star removed on another device or offline came back on
     * the next sync. The client uses `updateStars`; this stays for bundles a service worker
     * still serves from before it.
     */
    syncStars: trpcBaseProcedure
      .input(z.object({ courseIds: z.array(z.string()) }))
      .use(ensureUserExistsMiddleware)
      .mutation(async ({ input, ctx }) => {
        const { user, prisma } = ctx;

        const { courseIds } = input;

        try {
          if (courseIds.length > 0) {
            await prisma.star.createMany({
              data: courseIds.map((courseId) => ({
                courseId,
                userId: user.uuid,
                courseType: CourseType.PROGRAM,
              })),
              skipDuplicates: true,
            });
          }

          // organisers get their own blocks starred for them, see `ensureOrganiserStars`
          await ensureOrganiserStars(prisma, user.uuid);

          const allStars = await prisma.star.findMany({
            where: { userId: user.uuid },
            select: { courseId: true },
          });
          return allStars.map((s: { courseId: string }) => s.courseId);
        } catch (error) {
          logger.warn('Could not sync the stars with the database', {
            error,
            'user.id': user.uuid,
          });
          return courseIds;
        }
      }),

    getStarCount: trpcBaseProcedure
      .input(z.object({ courseId: z.string() }))
      .query(async ({ input, ctx }) => {
        const { prisma } = ctx;

        try {
          return await prisma.star.count({
            where: {
              courseId: input.courseId,
              courseType: CourseType.PROGRAM,
            },
          });
        } catch (error) {
          logger.warn('Could not count the stars', { error, 'course.id': input.courseId });
          return 0;
        }
      }),
  }),
});
