import { getCourseStatuses } from '@/features/schedule/api/get-course-statuses';
import prisma from '@/lib/db/prisma';
import { CourseType } from '@/lib/prisma/enums';
import { forceDynamicOnBuild } from '@/utils/is-pre-rendering';

jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('payload', () => ({
  getPayload: jest.fn(),
}));

jest.mock('next/cache', () => ({
  cacheLife: jest.fn(),
  cacheTag: jest.fn(),
}));

jest.mock('@/utils/is-pre-rendering', () => ({
  forceDynamicOnBuild: jest.fn().mockResolvedValue(false),
}));

jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: {
    enrollment: {
      groupBy: jest.fn(),
      findMany: jest.fn(),
    },
    chat: {
      findMany: jest.fn(),
    },
  },
}));

import { cacheTag } from 'next/cache';
import { getPayload } from 'payload';

/** The mocked singleton of `@/lib/db/prisma`, as the jest.mock above shapes it. */
const prismaMock = prisma as unknown as {
  enrollment: { groupBy: jest.Mock; findMany: jest.Mock };
  chat: { findMany: jest.Mock };
};

describe('getCourseStatuses', () => {
  const mockFind = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    (getPayload as unknown as jest.Mock).mockResolvedValue({ find: mockFind });
    prismaMock.enrollment.groupBy.mockResolvedValue([]);
    prismaMock.chat.findMany.mockResolvedValue([]);
  });

  it('answers the same for everybody: the count, the CMS fields and the chat', async () => {
    mockFind.mockResolvedValue({
      docs: [
        {
          id: 'seilbruecke',
          participants_max: 12,
          enable_enrolment: true,
          hide_participant_list: false,
        },
        {
          id: 'theater',
          // Payload stores an emptied number field as null: no limit
          participants_max: null,
          enable_enrolment: true,
          hide_participant_list: null,
        },
      ],
    });
    prismaMock.enrollment.groupBy.mockResolvedValue([
      { courseId: 'seilbruecke', _count: { _all: 7 } },
    ]);
    prismaMock.chat.findMany.mockResolvedValue([
      { uuid: 'chat-seilbruecke', courseId: 'seilbruecke' },
    ]);

    const result = await getCourseStatuses(['seilbruecke', 'theater', 'deleted-block']);

    // a block deleted in the CMS since the client cached its id is left out, and the answer
    // carries no per-user field: `isEnrolled` belongs to `getMyEnrollments` now (#2545)
    expect(result).toEqual({
      seilbruecke: {
        enrolledCount: 7,
        maxParticipants: 12,
        enableEnrolment: true,
        hideList: false,
        chatId: 'chat-seilbruecke',
      },
      theater: {
        enrolledCount: 0,
        maxParticipants: undefined,
        enableEnrolment: true,
        hideList: null,
        chatId: undefined,
      },
    });
    // the enrolment mutations flush `course-statuses`, an edit in the CMS flushes the
    // `collection:camp-schedule-entry` tag; both must reach this entry
    expect(cacheTag).toHaveBeenCalledWith(
      'payload',
      'collection:camp-schedule-entry',
      'camp-schedule-entry',
      'course-statuses',
    );
  });

  it("counts workshop enrolments in the database, without reading anyone's", async () => {
    mockFind.mockResolvedValue({
      docs: [
        {
          id: 'seilbruecke',
          participants_max: 12,
          enable_enrolment: true,
          hide_participant_list: false,
        },
      ],
    });
    prismaMock.enrollment.groupBy.mockResolvedValue([
      { courseId: 'seilbruecke', _count: { _all: 7 } },
    ]);

    const result = await getCourseStatuses(['seilbruecke']);

    expect(result['seilbruecke']?.enrolledCount).toBe(7);
    expect(prismaMock.enrollment.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { courseId: { in: ['seilbruecke'] }, courseType: CourseType.PROGRAM },
      }),
    );
    // the bulk answer reads no enrolment of one user, so it stays cacheable for all (#2545)
    expect(prismaMock.enrollment.findMany).not.toHaveBeenCalled();
  });

  it('answers nothing while the build prerenders pages', async () => {
    jest.mocked(forceDynamicOnBuild).mockResolvedValueOnce(true);

    expect(await getCourseStatuses(['seilbruecke'])).toEqual({});
    expect(mockFind).not.toHaveBeenCalled();
  });
});
