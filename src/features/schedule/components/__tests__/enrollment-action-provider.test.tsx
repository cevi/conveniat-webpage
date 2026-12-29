/**
 * @jest-environment jsdom
 */

import { EnrollmentAction } from '@/features/schedule/components/enrollment-action';
import { ScheduleStatusProvider } from '@/features/schedule/context/schedule-status-context';
import type { TestTrpc } from '@/trpc/test-trpc';
import { createTestTrpc } from '@/trpc/test-trpc';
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

/** 41 blocks: the provider asks for them in the two chunks of 40 and one. */
const COURSE_IDS = ['workshop-1', ...Array.from({ length: 40 }, (_, index) => `block-${index}`)];
const CHUNK_A = COURSE_IDS.slice(0, 40);
const CHUNK_B = COURSE_IDS.slice(40);

/** the enrolment the server holds open until the test answers it */
interface OpenRequest {
  resolve: (data: unknown) => void;
  reject: (error: unknown) => void;
}
let openRequests: OpenRequest[] = [];

const answerOpenRequest = async (outcome: { data: unknown }): Promise<void> => {
  const request = openRequests.shift();
  if (request === undefined) throw new Error('no request is open on the server');
  await act(async () => {
    request.resolve(outcome.data);
    await Promise.resolve();
  });
};

describe('EnrollmentAction behind the ScheduleStatusProvider (#2546)', () => {
  let enrolledCounts: Record<string, number>;
  let enrolledProgramIds: Set<string>;

  beforeEach(() => {
    openRequests = [];
    enrolledCounts = { 'workshop-1': 3 };
    enrolledProgramIds = new Set();
  });

  const renderProgramme = (testTrpc: TestTrpc): void => {
    render(
      <ScheduleStatusProvider courseIds={COURSE_IDS} isOnline>
        <EnrollmentAction
          courseId="workshop-1"
          timeslot={{ date: '2100-07-24T00:00:00.000Z', time: '09:00 - 10:00' }}
        />
      </ScheduleStatusProvider>,
      { wrapper: testTrpc.wrapper },
    );
  };

  it('shows the enrolment before the server answers and refetches only the chunk that holds it', async () => {
    const testTrpc = createTestTrpc({
      'schedule.getCourseStatuses': (input) => {
        const { courseIds } = input as { courseIds: string[] };
        return Object.fromEntries(
          courseIds.map((courseId) => [
            courseId,
            {
              enrolledCount: enrolledCounts[courseId] ?? 0,
              maxParticipants: 12,
              enableEnrolment: true,
              hideList: false,
              chatId: undefined,
            },
          ]),
        );
      },
      'schedule.getMyEnrollments': () => [...enrolledProgramIds],
      'schedule.enrollInCourse': () =>
        new Promise((resolve, reject) => {
          openRequests.push({
            resolve: (data) => {
              // the server commits the enrolment, and the answer confirms the optimistic one
              enrolledCounts['workshop-1'] = (enrolledCounts['workshop-1'] ?? 0) + 1;
              enrolledProgramIds.add('workshop-1');
              resolve(data);
            },
            reject,
          });
        }),
    });
    renderProgramme(testTrpc);

    await waitFor(() => expect(screen.getByRole('button', { name: 'Einschreiben' })).toBeEnabled());

    fireEvent.click(screen.getByRole('button', { name: 'Einschreiben' }));
    await waitFor(() => expect(openRequests).toHaveLength(1));

    // the screen shows the enrolment without waiting for the round trip
    expect(screen.getByText('Angemeldet')).toBeInTheDocument();

    await answerOpenRequest({ data: {} });

    // the server's answer lands, and only the chunk holding the block asks again: the mount
    // fetched both chunks once, the settled enrolment refetches the one that holds it
    const askedFor = (courseIds: string[]): number =>
      testTrpc.calls.filter(
        (call) =>
          call.path === 'schedule.getCourseStatuses' &&
          (call.input as { courseIds: string[] }).courseIds.join(',') === courseIds.join(','),
      ).length;
    await waitFor(() => expect(askedFor(CHUNK_A) + askedFor(CHUNK_B)).toBe(3));
    expect(askedFor(CHUNK_A)).toBe(2); // the mount, and the enrolment that changed it
    expect(askedFor(CHUNK_B)).toBe(1); // the mount only

    expect(screen.getByText('Angemeldet')).toBeInTheDocument();
    expect(screen.getByText('8 von 12 Plätzen frei')).toBeInTheDocument();
  });
});
