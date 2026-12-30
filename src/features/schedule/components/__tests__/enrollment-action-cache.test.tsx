/**
 * @jest-environment jsdom
 */

import type { CourseStatusShared } from '@/features/schedule/api/get-course-statuses';
import { EnrollmentAction } from '@/features/schedule/components/enrollment-action';
import type { ProcedureHandler, TestTrpc } from '@/trpc/test-trpc';
import { createTestTrpc, testTrpcError } from '@/trpc/test-trpc';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
jest.mock('next-auth/react', () => ({
  useSession: (): { status: string } => ({ status: 'authenticated' }),
}));
jest.mock('@/hooks/use-current-locale', () => ({
  useCurrentLocale: (): string => 'de',
}));
jest.mock('@/hooks/use-star', () => ({
  useStar: (): unknown => ({ isStarred: (): boolean => false, toggleStar: jest.fn() }),
}));
// the provider is not mounted here: these tests read and write the cache the mutations keep,
// not the screen the provider builds from it
jest.mock('@/features/schedule/context/schedule-status-context', () => ({
  useCourseStatus: (): unknown => ({
    status: {
      enrolledCount: mockStatus.enrolledCount,
      maxParticipants: 12,
      isEnrolled: mockStatus.isEnrolled,
      enableEnrolment: true,
    },
    isLoading: false,
    isOnline: true,
  }),
}));

let mockStatus = { enrolledCount: 3, isEnrolled: false };

const COURSE_ID = 'workshop-1';
const CONFLICT_ID = 'block-conflict';
/** the chunk the block sits in, and one it does not */
const CHUNK_A = [COURSE_ID, CONFLICT_ID];
const CHUNK_B = ['block-y'];

/** the requests the server holds open until the test answers them */
interface OpenRequest {
  resolve: (data: unknown) => void;
  reject: (error: unknown) => void;
}
let openRequests: OpenRequest[] = [];

const pendingRequest: ProcedureHandler = () =>
  new Promise((resolve, reject) => {
    openRequests.push({ resolve, reject });
  });

const answerOpenRequest = async (
  outcome: { data: unknown } | { error: unknown },
): Promise<void> => {
  const request = openRequests.shift();
  if (request === undefined) throw new Error('no request is open on the server');
  await act(async () => {
    if ('data' in outcome) request.resolve(outcome.data);
    else request.reject(outcome.error);
    await Promise.resolve();
  });
};

const statusOf = (enrolledCount: number): CourseStatusShared => ({
  enrolledCount,
  maxParticipants: 12,
  enableEnrolment: true,
  hideList: false,
  chatId: undefined,
});

/** the cache as the Programm holds it: two chunks of statuses and the user's enrolments */
const seedEnrolmentCache = (testTrpc: TestTrpc, myEnrollments: string[]): void => {
  const { queryClient, trpc } = testTrpc;
  queryClient.setQueryData(trpc.schedule.getCourseStatuses.queryKey({ courseIds: CHUNK_A }), {
    [COURSE_ID]: statusOf(3),
    [CONFLICT_ID]: statusOf(5),
  });
  queryClient.setQueryData(trpc.schedule.getCourseStatuses.queryKey({ courseIds: CHUNK_B }), {
    'block-y': statusOf(0),
  });
  queryClient.setQueryData(trpc.schedule.getMyEnrollments.queryKey(), myEnrollments);
};

const chunkStatuses = (
  testTrpc: TestTrpc,
  courseIds: string[],
): Record<string, CourseStatusShared> | undefined =>
  testTrpc.queryClient.getQueryData<Record<string, CourseStatusShared>>(
    testTrpc.trpc.schedule.getCourseStatuses.queryKey({ courseIds }),
  );

const myEnrollments = (testTrpc: TestTrpc): string[] | undefined =>
  testTrpc.queryClient.getQueryData<string[]>(testTrpc.trpc.schedule.getMyEnrollments.queryKey());

const isChunkMarkedForRefetch = (testTrpc: TestTrpc, courseIds: string[]): boolean =>
  testTrpc.queryClient.getQueryState(
    testTrpc.trpc.schedule.getCourseStatuses.queryKey({ courseIds }),
  )?.isInvalidated ?? false;

const renderBlock = (testTrpc: TestTrpc): void => {
  render(
    <EnrollmentAction
      courseId={COURSE_ID}
      timeslot={{ date: '2100-07-24T00:00:00.000Z', time: '09:00 - 10:00' }}
    />,
    { wrapper: testTrpc.wrapper },
  );
};

describe('EnrollmentAction and the enrolment caches (#2546)', () => {
  beforeEach(() => {
    openRequests = [];
    mockStatus = { enrolledCount: 3, isEnrolled: false };
  });

  it('patches the chunk and the own enrolments before the server answers, and marks only that chunk for refetch', async () => {
    const testTrpc = createTestTrpc({ 'schedule.enrollInCourse': pendingRequest });
    seedEnrolmentCache(testTrpc, []);
    renderBlock(testTrpc);

    fireEvent.click(screen.getByRole('button', { name: 'Einschreiben' }));
    await waitFor(() => expect(openRequests).toHaveLength(1));

    // the count moved with the tap, and the enrolment the screen computes from it with it
    expect(chunkStatuses(testTrpc, CHUNK_A)?.[COURSE_ID]?.enrolledCount).toBe(4);
    expect(myEnrollments(testTrpc)).toEqual([COURSE_ID]);

    await answerOpenRequest({ data: {} });
    await waitFor(() => expect(isChunkMarkedForRefetch(testTrpc, CHUNK_A)).toBe(true));

    // the chunk without the block keeps its cache until its own five minutes are up
    expect(isChunkMarkedForRefetch(testTrpc, CHUNK_B)).toBe(false);
    expect(myEnrollments(testTrpc)).toEqual([COURSE_ID]);
  });

  it('puts the count and the enrolment back when the server refuses', async () => {
    const testTrpc = createTestTrpc({ 'schedule.enrollInCourse': pendingRequest });
    seedEnrolmentCache(testTrpc, []);
    renderBlock(testTrpc);

    fireEvent.click(screen.getByRole('button', { name: 'Einschreiben' }));
    await waitFor(() => expect(openRequests).toHaveLength(1));
    expect(chunkStatuses(testTrpc, CHUNK_A)?.[COURSE_ID]?.enrolledCount).toBe(4);

    await answerOpenRequest({
      error: testTrpcError('BAD_REQUEST', { reason: 'workshopFull' }),
    });

    // the refusal shows the state from before the tap, not the optimistic one
    await waitFor(() =>
      expect(chunkStatuses(testTrpc, CHUNK_A)?.[COURSE_ID]?.enrolledCount).toBe(3),
    );
    expect(myEnrollments(testTrpc)).toEqual([]);
  });

  it('switching patches both blocks and marks only their chunk for refetch', async () => {
    const testTrpc = createTestTrpc({
      'schedule.enrollInCourse': pendingRequest,
      'schedule.switchEnrollment': pendingRequest,
    });
    seedEnrolmentCache(testTrpc, [CONFLICT_ID]);
    renderBlock(testTrpc);

    // the enrolment collides with another block, and the dialog offers to leave it
    fireEvent.click(screen.getByRole('button', { name: 'Einschreiben' }));
    await waitFor(() => expect(openRequests).toHaveLength(1));
    await answerOpenRequest({
      error: testTrpcError('CONFLICT', {
        reason: 'timeConflict',
        params: { kind: 'workshop', title: 'Anderer Kurs', id: CONFLICT_ID },
      }),
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Zu diesem Workshop wechseln' }));
    await waitFor(() => expect(openRequests).toHaveLength(1));

    // the new block moved up, the left one down, and the enrolments follow both
    expect(chunkStatuses(testTrpc, CHUNK_A)?.[COURSE_ID]?.enrolledCount).toBe(4);
    expect(chunkStatuses(testTrpc, CHUNK_A)?.[CONFLICT_ID]?.enrolledCount).toBe(4);
    expect(myEnrollments(testTrpc)).toEqual([COURSE_ID]);

    await answerOpenRequest({ data: {} });
    await waitFor(() => expect(isChunkMarkedForRefetch(testTrpc, CHUNK_A)).toBe(true));
    expect(isChunkMarkedForRefetch(testTrpc, CHUNK_B)).toBe(false);
  });

  it('switching away from a shift leaves neither cache for it', async () => {
    const testTrpc = createTestTrpc({
      'schedule.enrollInCourse': pendingRequest,
      'schedule.switchEnrollment': pendingRequest,
    });
    seedEnrolmentCache(testTrpc, []);
    renderBlock(testTrpc);

    fireEvent.click(screen.getByRole('button', { name: 'Einschreiben' }));
    await waitFor(() => expect(openRequests).toHaveLength(1));
    await answerOpenRequest({
      error: testTrpcError('CONFLICT', {
        reason: 'timeConflict',
        params: { kind: 'shift', title: 'Nachtdienst', id: 'shift-1' },
      }),
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Zu diesem Workshop wechseln' }));
    await waitFor(() => expect(openRequests).toHaveLength(1));

    // a shift sits in no status chunk, and `getMyEnrollments` answers program blocks only
    expect(chunkStatuses(testTrpc, CHUNK_A)?.[COURSE_ID]?.enrolledCount).toBe(4);
    expect(myEnrollments(testTrpc)).toEqual([COURSE_ID]);

    await answerOpenRequest({ data: {} });
    await waitFor(() => expect(isChunkMarkedForRefetch(testTrpc, CHUNK_A)).toBe(true));
  });

  it('leaving takes the count and the enrolment down before the server answers', async () => {
    mockStatus = { enrolledCount: 3, isEnrolled: true };
    const testTrpc = createTestTrpc({ 'schedule.unenrollFromCourse': pendingRequest });
    seedEnrolmentCache(testTrpc, [COURSE_ID]);
    renderBlock(testTrpc);

    fireEvent.click(screen.getByRole('button', { name: 'Abmelden' }));
    await waitFor(() => expect(openRequests).toHaveLength(1));

    expect(chunkStatuses(testTrpc, CHUNK_A)?.[COURSE_ID]?.enrolledCount).toBe(2);
    expect(myEnrollments(testTrpc)).toEqual([]);

    await answerOpenRequest({ data: {} });
    await waitFor(() => expect(isChunkMarkedForRefetch(testTrpc, CHUNK_A)).toBe(true));
    expect(isChunkMarkedForRefetch(testTrpc, CHUNK_B)).toBe(false);
  });
});
