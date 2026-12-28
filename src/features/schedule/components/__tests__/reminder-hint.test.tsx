/**
 * @jest-environment jsdom
 */

import { ReminderHint } from '@/features/schedule/components/reminder-button';
import { createTestTrpc } from '@/trpc/test-trpc';
import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';

jest.mock('@/hooks/use-auth-status', () => ({ useAuthStatus: (): string => 'authenticated' }));
jest.mock('@/lib/star-sync', () => ({ isStarredRow: (): boolean => true }));
jest.mock('@/lib/tanstack-db', () => ({
  setLocalStar: jest.fn(),
  starsCollection: { get: jest.fn() },
}));
jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);

const renderHint = (areRemindersOn: boolean): { calls: { path: string }[] } => {
  const { wrapper, calls } = createTestTrpc({
    'schedule.reminders.getReminders': () => [
      { entryId: 'block-1', entryKind: 'program', isOn: true, isAutomatic: false },
    ],
    'schedule.reminders.getReminderSettings': () => ({
      leadMinutes: 15,
      atStart: true,
      hasPushDevice: true,
    }),
    'pushSwitches.getPushSwitches': () => ({
      announcements: true,
      chats: true,
      forum: true,
      reminders: areRemindersOn,
    }),
  });
  render(<ReminderHint entryId="block-1" entryKind="program" locale="de" />, { wrapper });
  return { calls };
};

describe('the hint under a reminder', () => {
  it('says that reminders are turned off, and leads to the push settings', async () => {
    renderHint(false);

    expect(await screen.findByText(/Erinnerungen/)).toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAttribute('href', '/app/settings/push');
  });

  it('stays away while reminders are on', async () => {
    const { calls } = renderHint(true);

    await waitFor(() => expect(calls).toHaveLength(3));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
