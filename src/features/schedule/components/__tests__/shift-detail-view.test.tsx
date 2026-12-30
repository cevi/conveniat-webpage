/**
 * @jest-environment jsdom
 */

import { ShiftDetailView } from '@/features/schedule/components/shift-detail-view';
import { createTestTrpc, testTrpcError } from '@/trpc/test-trpc';
import { onlineManager } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import type React from 'react';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
jest.mock('next/navigation', () => ({
  useRouter: (): { replace: jest.Mock } => ({ replace: jest.fn() }),
  usePathname: (): string => '/app/helper-portal',
  useSearchParams: (): URLSearchParams => new URLSearchParams(),
}));
jest.mock('next-auth/react', () => ({
  useSession: (): { status: string } => ({ status: 'authenticated' }),
}));
jest.mock('@/hooks/use-current-locale', () => ({
  useCurrentLocale: (): string => 'de',
}));
jest.mock('@/hooks/use-online-status', () => ({
  useOnlineStatus: (): boolean => true,
  recheckNetwork: jest.fn(),
}));

// the app shell and the parts of the page that have data of their own
jest.mock('@/components/footer/hide-footer-context', () => ({
  AppFooterController: (): React.ReactNode => <></>,
}));
jest.mock('@/components/header/hide-header-context', () => ({
  SetHideHeader: (): React.ReactNode => <></>,
}));
jest.mock('@/features/schedule/components/organiser-contacts', () => ({
  OrganiserContacts: (): React.ReactNode => <></>,
}));
jest.mock('@/features/schedule/components/reminder-button', () => ({
  ReminderButton: (): React.ReactNode => <></>,
  ReminderHint: (): React.ReactNode => <></>,
}));
jest.mock('@/features/schedule/components/schedule-mini-map', () => ({
  mapCenterOf: (): undefined => undefined,
  ScheduleMiniMap: (): React.ReactNode => <></>,
}));
jest.mock('@/features/schedule/components/shift-main-content', () => ({
  ShiftMainContent: (): React.ReactNode => <></>,
}));
jest.mock('@/features/schedule/components/shift-roster', () => ({
  ShiftRoster: (): React.ReactNode => <></>,
}));
jest.mock('@/features/schedule/components/shift-share-button', () => ({
  ShiftShareButton: (): React.ReactNode => <></>,
}));

const renderShiftOn = (date: string, isEnrolled = false, cancelledAt?: string): void => {
  const { wrapper } = createTestTrpc({
    'schedule.getHelperShifts': () => [
      {
        id: 'shift-1',
        title: 'Abwasch',
        description: '',
        timeslot: { date, time: '08:00 - 12:00' },
        enable_enrolment: true,
        cancelledAt,
        organiser: [],
      },
    ],
    'shifts.getShiftStatus': () => ({
      enrolledCount: 1,
      maxParticipants: 5,
      isEnrolled,
      isAdmin: false,
      isOrganiser: false,
      enableEnrolment: true,
      participants: [],
      unenrollmentDeadline: date,
    }),
  });
  render(<ShiftDetailView shiftId="shift-1" locale="de" />, { wrapper });
};

describe('ShiftDetailView', () => {
  it('offers the enrolment of a Schichteinsatz that is still to come', async () => {
    renderShiftOn('2100-07-24T00:00:00.000Z');

    expect(await screen.findByRole('button', { name: 'Einschreiben' })).toBeEnabled();
    expect(screen.queryByText(/Vorbei/)).toBeNull();
  });

  it('says that a Schichteinsatz is over and offers no enrolment', async () => {
    renderShiftOn('2020-07-24T00:00:00.000Z');

    // the status has loaded, which is what the button would wait for
    expect(await screen.findByText('1 von 5 Plätzen belegt')).toBeInTheDocument();
    expect(screen.getByText(/Vorbei/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Einschreiben' })).toBeNull();
  });

  it('still tells a helper that they were enrolled in it', async () => {
    renderShiftOn('2020-07-24T00:00:00.000Z', true);

    expect(await screen.findByText('Angemeldet')).toBeInTheDocument();
  });

  it('marks a cancelled Schichteinsatz and offers neither enrolment nor places', async () => {
    renderShiftOn('2100-07-24T00:00:00.000Z', false, '2100-07-20T08:00:00.000Z');

    expect(await screen.findByText('Abgesagt')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Einschreiben' })).toBeNull();
    expect(screen.queryByText(/Plätzen belegt/)).toBeNull();
  });

  describe('without the Schichteinsatz', () => {
    const linkedId = '0123456789abcdef01234567';
    afterEach(() => {
      act(() => onlineManager.setOnline(true));
    });

    it('says that it could not be loaded when the feed fails', async () => {
      const { wrapper } = createTestTrpc({
        'shifts.getShiftStatus': () => null,
        'schedule.getHelperShifts': () => {
          throw testTrpcError('INTERNAL_SERVER_ERROR');
        },
      });
      render(<ShiftDetailView shiftId={linkedId} locale="de" />, { wrapper });

      expect(
        await screen.findByText('Der Schichteinsatz konnte nicht geladen werden'),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Erneut versuchen' })).toBeEnabled();
      expect(screen.queryByText('Schichteinsatz nicht gefunden')).toBeNull();
    });

    it('says that it could not be loaded when only the linked one fails', async () => {
      const { wrapper } = createTestTrpc({
        'shifts.getShiftStatus': () => null,
        'schedule.getHelperShifts': () => [],
        'schedule.getHelperShift': () => {
          throw testTrpcError('INTERNAL_SERVER_ERROR');
        },
      });
      render(<ShiftDetailView shiftId={linkedId} locale="de" />, { wrapper });

      expect(
        await screen.findByText('Der Schichteinsatz konnte nicht geladen werden'),
      ).toBeInTheDocument();
    });

    it('says that the phone is offline', () => {
      act(() => onlineManager.setOnline(false));
      const { wrapper } = createTestTrpc({
        'shifts.getShiftStatus': () => null,
        'schedule.getHelperShifts': () => [],
        'schedule.getHelperShift': () => null,
      });
      render(<ShiftDetailView shiftId={linkedId} locale="de" />, { wrapper });

      expect(screen.getByText('Du bist offline')).toBeInTheDocument();
      expect(screen.queryByText('Schichteinsatz nicht gefunden')).toBeNull();
    });

    it('says that there is none once the server answered so', async () => {
      const { wrapper } = createTestTrpc({
        'shifts.getShiftStatus': () => null,
        'schedule.getHelperShifts': () => [],
        'schedule.getHelperShift': () => null,
      });
      render(<ShiftDetailView shiftId={linkedId} locale="de" />, { wrapper });

      expect(await screen.findByText('Schichteinsatz nicht gefunden')).toBeInTheDocument();
    });
  });
});
