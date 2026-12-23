/**
 * @jest-environment jsdom
 */

import { render, screen, waitFor } from '@testing-library/react';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);

import type { CourseStatusShared } from '@/features/schedule/api/get-course-statuses';
import {
  ScheduleStatusProvider,
  useCourseStatus,
} from '@/features/schedule/context/schedule-status-context';
import { createTestTrpc } from '@/trpc/test-trpc';
import type React from 'react';

/** What the enrol button reads: the computed `isEnrolled` and the shared count. */
const StatusReader = ({ courseId }: { courseId: string }): React.ReactNode => {
  const { status } = useCourseStatus(courseId);
  return (
    <div>
      <span data-testid="enrolled">{String(status?.isEnrolled ?? 'none')}</span>
      <span data-testid="count">{String(status?.enrolledCount ?? 'none')}</span>
    </div>
  );
};

const renderProvider = (
  handlers: Parameters<typeof createTestTrpc>[0],
  courseIds: string[] = ['seilbruecke', 'theater'],
): void => {
  const { wrapper } = createTestTrpc(handlers);
  render(
    <ScheduleStatusProvider courseIds={courseIds} isOnline>
      <StatusReader courseId="seilbruecke" />
    </ScheduleStatusProvider>,
    { wrapper },
  );
};

/** The bulk answer as the server sends it now: no `isEnrolled`, see #2545. */
const sharedStatuses = (): Record<string, unknown> => ({
  seilbruecke: {
    enrolledCount: 7,
    maxParticipants: 12,
    enableEnrolment: true,
    hideList: false,
    chatId: undefined,
  },
  theater: {
    enrolledCount: 2,
    maxParticipants: undefined,
    enableEnrolment: true,
    hideList: false,
    chatId: undefined,
  },
});

describe('ScheduleStatusProvider and the computed isEnrolled', () => {
  it('computes isEnrolled from the own enrolments, which the bulk answer no longer carries', async () => {
    renderProvider({
      'schedule.getCourseStatuses': () => sharedStatuses(),
      'schedule.getMyEnrollments': () => ['seilbruecke'],
    });

    await waitFor(() => expect(screen.getByTestId('enrolled')).toHaveTextContent('true'));
    expect(screen.getByTestId('count')).toHaveTextContent('7');
  });

  it('reads a blob restored from the old shape defensively: the computed value wins', async () => {
    const { wrapper, queryClient, trpc } = createTestTrpc({
      // the refetch fails, so the restored blob is all the status the screen ever sees
      'schedule.getCourseStatuses': () => {
        throw new Error('offline');
      },
      'schedule.getMyEnrollments': () => [],
    });
    // yesterday's blob: the server used to send `isEnrolled` and `isAdmin` with the status,
    // and a returning user restores exactly that shape from IndexedDB
    const restoredBlob = {
      seilbruecke: {
        enrolledCount: 3,
        maxParticipants: 12,
        isEnrolled: true,
        isAdmin: false,
        enableEnrolment: true,
        hideList: false,
        chatId: undefined,
      },
    };
    queryClient.setQueryData(
      trpc.schedule.getCourseStatuses.queryKey({ courseIds: ['seilbruecke', 'theater'] }),
      restoredBlob as unknown as Record<string, CourseStatusShared>,
    );

    render(
      <ScheduleStatusProvider courseIds={['seilbruecke', 'theater']} isOnline>
        <StatusReader courseId="seilbruecke" />
      </ScheduleStatusProvider>,
      { wrapper },
    );

    // the restored `isEnrolled: true` must not leak onto the screen while the enrolments load
    expect(screen.getByTestId('enrolled')).toHaveTextContent('false');
    await waitFor(() => expect(screen.getByTestId('enrolled')).toHaveTextContent('false'));
  });
});
