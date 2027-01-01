import { CourseType } from '@/lib/prisma/enums';
import type { Context } from '@/trpc/init';
import { createCallerFactory, createTRPCRouter } from '@/trpc/init';
import type { Locale } from '@/types/types';

jest.mock('@payload-config', () => ({}), { virtual: true });

jest.mock('payload', () => ({
  getPayload: jest.fn(),
  NotFound: class NotFound extends Error {},
}));

jest.mock('next/cache', () => ({
  revalidateTag: jest.fn(),
}));

// the rate limiter imports the client, whose connection would keep Jest from exiting
jest.mock('@/lib/db/redis', () => ({ redis: {} }));

jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: {},
}));

jest.mock('@/utils/auth', () => ({
  auth: jest.fn(),
}));

jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { APP_HOST_URL: 'https://example.test' },
}));

// `superjson` ships untranspiled ESM and is only the wire transformer; a direct caller never
// serializes anything, so a stub keeps this suite out of the ESM transform allowlist.
jest.mock('superjson', () => ({
  __esModule: true,
  default: {
    serialize: (value: unknown): { json: unknown } => ({ json: value }),
    deserialize: (value: { json: unknown }): unknown => value.json,
  },
}));

jest.mock('@/utils/get-locale-from-cookies', () => ({
  getLocaleFromCookies: jest.fn(),
}));

jest.mock('@/features/chat/api/database-interactions/create-new-chat', () => ({
  createNewChat: jest.fn(),
}));

jest.mock('@/features/payload-cms/payload-cms/utils/sync-course-chat', () => ({
  syncCourseChat: jest.fn(),
}));

jest.mock('@/features/schedule/api/organiser-entries', () => ({
  ensureOrganiserStars: jest.fn(),
}));

jest.mock('@/lib/db/publish-membership-revoked', () => ({
  publishMembershipRevoked: jest.fn(),
}));

jest.mock('@/utils/markdown-to-lexical', () => ({
  convertLexicalToMarkdown: jest.fn(),
  convertMarkdownToLexical: jest.fn(),
}));

import { scheduleRouter } from '@/features/schedule/api/schedule-router';
import { shiftsRouter } from '@/features/schedule/api/shifts-router';
import { getPayload } from 'payload';

const createCaller = createCallerFactory(
  createTRPCRouter({ schedule: scheduleRouter, shifts: shiftsRouter }),
);
type Caller = ReturnType<typeof createCaller>;

const timeslot = { date: '2027-07-24T00:00:00.000Z', time: '09:00 - 10:00' };

/** The arguments of `payload.find` that decide in which language a title comes back. */
interface LocaleArguments {
  collection: 'camp-schedule-entry' | 'helper-shifts';
  locale?: Locale;
  fallbackLocale?: Locale;
  where?: { cancelledAt?: { exists: boolean } };
}

/** The block or shift the person is enrolled in already, as Payload and Postgres name its kind. */
const OTHER = {
  workshop: { collection: 'camp-schedule-entry', courseType: CourseType.PROGRAM },
  shift: { collection: 'helper-shifts', courseType: CourseType.SHIFT },
} as const;

describe('a time conflict and its title', () => {
  let isInTransaction = false;
  const find = jest.fn();
  const enrollment = {
    create: jest.fn(),
    delete: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
  };
  const prisma: Record<string, unknown> = {
    user: {
      upsert: jest.fn().mockResolvedValue({}),
      findUnique: jest.fn().mockResolvedValue({ hofIds: [] }),
    },
    enrollment,
    chat: { findFirst: jest.fn() },
    $executeRaw: jest.fn(),
    $transaction: async (run: (tx: unknown) => Promise<unknown>): Promise<unknown> => {
      isInTransaction = true;
      try {
        return await run(prisma);
      } finally {
        isInTransaction = false;
      }
    },
  };

  const callerIn = (locale: Locale): Caller =>
    createCaller({
      user: { uuid: 'helper-1', name: 'Anna Muster' },
      locale,
      prisma,
    } as unknown as Context);

  /** Enrols the person in `kind`, and answers like Payload with `localization.fallback: false`. */
  const enrolledIn = (
    kind: 'workshop' | 'shift',
    titles: Partial<Record<Locale, string>>,
    { isCancelled = false } = {},
  ): void => {
    const { collection, courseType } = OTHER[kind];
    enrollment.findMany.mockResolvedValue([{ courseId: 'other', courseType }]);
    find.mockImplementation((query: LocaleArguments) => {
      const isLeftOut = isCancelled && query.where?.cancelledAt?.exists === false;
      if (query.collection !== collection || isLeftOut) return Promise.resolve({ docs: [] });
      const fallback =
        query.fallbackLocale === undefined ? undefined : titles[query.fallbackLocale];
      const title = titles[query.locale ?? 'de'] ?? fallback;
      return Promise.resolve({ docs: [{ id: 'other', title, timeslot }] });
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({ now: new Date('2027-07-23T12:00:00.000Z') });
    (getPayload as unknown as jest.Mock).mockResolvedValue({
      findByID: jest.fn().mockResolvedValue({ enable_enrolment: true, timeslot }),
      find,
    });
    enrollment.findFirst.mockResolvedValue({ courseType: CourseType.PROGRAM });
    enrollment.count.mockResolvedValue(0);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe.each<[string, (caller: Caller) => Promise<unknown>]>([
    [
      'enrolling in a block',
      (caller): Promise<unknown> => caller.schedule.enrollInCourse({ courseId: 'new' }),
    ],
    [
      'switching into a block',
      (caller): Promise<unknown> =>
        caller.schedule.switchEnrollment({ fromCourseId: 'old', toCourseId: 'new' }),
    ],
    [
      'enrolling in a shift',
      (caller): Promise<unknown> => caller.shifts.enrollInShift({ shiftId: 'new' }),
    ],
    [
      'switching into a shift',
      (caller): Promise<unknown> =>
        caller.shifts.switchIntoShift({ fromCourseId: 'old', toShiftId: 'new' }),
    ],
  ])('when %s', (_name, enrol) => {
    it('asks MongoDB nothing while others wait for the lock', async () => {
      enrolledIn('workshop', { de: 'Seilbrücke' }, { isCancelled: true });
      const askedInTransaction: boolean[] = [];
      const findByID = jest.fn(() => {
        askedInTransaction.push(isInTransaction);
        return Promise.resolve({ enable_enrolment: true, timeslot });
      });
      (getPayload as unknown as jest.Mock).mockResolvedValue({
        findByID,
        find: jest.fn(() => {
          askedInTransaction.push(isInTransaction);
          return Promise.resolve({ docs: [] });
        }),
      });

      await expect(enrol(callerIn('de'))).resolves.toEqual({ success: true });
      expect(askedInTransaction.length).toBeGreaterThanOrEqual(2);
      expect(askedInTransaction).not.toContain(true);
    });

    it('says that the entry is full before it says that it overlaps', async () => {
      enrolledIn('workshop', { de: 'Seilbrücke' });
      (getPayload as unknown as jest.Mock).mockResolvedValue({
        findByID: jest
          .fn()
          .mockResolvedValue({ enable_enrolment: true, participants_max: 1, timeslot }),
        find,
      });
      enrollment.count.mockResolvedValue(1);

      await expect(enrol(callerIn('de'))).rejects.toMatchObject({
        reason: expect.stringMatching(/Full$/) as string,
      });
    });

    describe.each(['workshop', 'shift'] as const)('that overlaps with a %s', (kind) => {
      it('is in the language of the person', async () => {
        enrolledIn(kind, { de: 'Seilbrücke', fr: 'Pont de corde' });

        await expect(enrol(callerIn('fr'))).rejects.toMatchObject({
          reason: 'timeConflict',
          params: { kind, title: 'Pont de corde', id: 'other' },
          // what the previous release parses
          message: `Time conflict with ${kind}: Pont de corde|other`,
        });
        expect(enrollment.create).not.toHaveBeenCalled();
      });

      it('is no conflict once the other was cancelled', async () => {
        enrolledIn(kind, { de: 'Seilbrücke' }, { isCancelled: true });

        await expect(enrol(callerIn('de'))).resolves.toEqual({ success: true });
        expect(enrollment.create).toHaveBeenCalledTimes(1);
      });

      it('is the German one without a translation', async () => {
        enrolledIn(kind, { de: 'Seilbrücke' });

        await expect(enrol(callerIn('fr'))).rejects.toMatchObject({
          reason: 'timeConflict',
          params: { kind, title: 'Seilbrücke', id: 'other' },
        });
      });
    });
  });

  describe.each<[string, CourseType, (caller: Caller) => Promise<unknown>]>([
    [
      'block',
      CourseType.PROGRAM,
      (caller): Promise<unknown> => caller.schedule.enrollInCourse({ courseId: 'same' }),
    ],
    [
      'shift',
      CourseType.SHIFT,
      (caller): Promise<unknown> => caller.shifts.enrollInShift({ shiftId: 'same' }),
    ],
  ])('when enrolling again in the same %s', (_name, courseType, enrol) => {
    it('succeeds without a second enrolment, also when the last place is taken', async () => {
      const own = { courseId: 'same', courseType, userId: 'helper-1' };
      (getPayload as unknown as jest.Mock).mockResolvedValue({
        findByID: jest.fn().mockResolvedValue({
          enable_enrolment: true,
          participants_max: 1,
          timeslot,
        }),
        find: jest.fn().mockResolvedValue({ docs: [{ id: 'same', title: 'Abwasch', timeslot }] }),
      });
      enrollment.count.mockResolvedValue(1);
      enrollment.findMany.mockResolvedValue([own]);
      enrollment.findUnique.mockResolvedValueOnce(own);

      await expect(enrol(callerIn('de'))).resolves.toEqual({ success: true });
      expect(enrollment.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { courseId_courseType_userId: own } }),
      );
      expect(enrollment.create).not.toHaveBeenCalled();
    });
  });
});
