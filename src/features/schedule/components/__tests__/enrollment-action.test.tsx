/**
 * @jest-environment jsdom
 */

import { EnrollmentAction } from '@/features/schedule/components/enrollment-action';
import { createTestTrpc } from '@/trpc/test-trpc';
import { render, screen } from '@testing-library/react';

let mockIsEnrolled = false;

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
jest.mock('@/features/schedule/context/schedule-status-context', () => ({
  useCourseStatus: (): unknown => ({
    status: {
      enrolledCount: 3,
      maxParticipants: 12,
      isEnrolled: mockIsEnrolled,
      enableEnrolment: true,
    },
    isEnrolled: mockIsEnrolled,
    availability: 'ready',
    isOnline: true,
  }),
}));

const renderBlockOn = (date: string): void => {
  render(<EnrollmentAction courseId="workshop-1" timeslot={{ date, time: '09:00 - 10:00' }} />, {
    wrapper: createTestTrpc().wrapper,
  });
};

describe('EnrollmentAction', () => {
  beforeEach(() => {
    mockIsEnrolled = false;
  });

  it('offers the enrolment of a block that is still to come', () => {
    renderBlockOn('2100-07-24T00:00:00.000Z');

    expect(screen.getByRole('button', { name: 'Einschreiben' })).toBeEnabled();
    expect(screen.getByText('9 von 12 Plätzen frei')).toBeInTheDocument();
  });

  it('says that a block is over and offers no enrolment', () => {
    renderBlockOn('2020-07-24T00:00:00.000Z');

    expect(screen.getByText('Vorbei')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('still tells a participant that they were enrolled in it', () => {
    mockIsEnrolled = true;
    renderBlockOn('2020-07-24T00:00:00.000Z');

    expect(screen.getByText('Angemeldet')).toBeInTheDocument();
  });
});
