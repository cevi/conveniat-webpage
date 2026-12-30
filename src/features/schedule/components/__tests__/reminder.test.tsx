/**
 * @jest-environment jsdom
 */

import { ProgrammeStarButton } from '@/features/schedule/components/programme-star-button';
import { ScheduleDetailActions } from '@/features/schedule/components/schedule-detail-actions';
import { useStarSync } from '@/hooks/use-star-sync';
import { useStoredRows } from '@/hooks/use-stored-rows';
import { flushPersonalData } from '@/lib/flush-personal-data';
import { isStarredRow } from '@/lib/star-sync';
import {
  reminderChangesCollection,
  setLocalReminder,
  setLocalStar,
  starsCollection,
} from '@/lib/tanstack-db';
import type { TestTrpc } from '@/trpc/test-trpc';
import { createTestTrpc, testTrpcError } from '@/trpc/test-trpc';
import '@testing-library/jest-dom';
import { act, fireEvent, render, screen } from '@testing-library/react';

let online = true;
let userId = 'ronja';

jest.mock('@/hooks/use-auth-status', () => ({ useAuthStatus: (): string => 'authenticated' }));
jest.mock('@/hooks/use-user-id', () => ({ useUserId: (): string => userId }));
jest.mock('@/hooks/use-online-status', () => ({ useOnlineStatus: (): boolean => online }));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);

/** What the database holds. */
const database = { reminders: new Map<string, boolean>(), stars: new Set<string>() };
/** Holds back or fails the next answers to a switched reminder. */
let beforeSaving: (() => Promise<void>) | undefined;
let areRemindersOn = true;
let server: TestTrpc;

const noNetwork = (): Promise<never> => Promise.reject(new TypeError('Failed to fetch'));

const crash = (): Promise<never> => Promise.reject(testTrpcError('INTERNAL_SERVER_ERROR'));

/** A block's page inside the app shell, which syncs. */
const Page: React.FC<{ entryId: string }> = ({ entryId }) => {
  const stars = useStoredRows(starsCollection);
  useStarSync(stars);
  const isStarred = stars.some((row) => row.id === entryId && isStarredRow(row));
  return (
    <>
      <ProgrammeStarButton
        entryId={entryId}
        isStarred={isStarred}
        isLocked={false}
        onToggle={() => setLocalStar(entryId, !isStarred)}
      />
      <ScheduleDetailActions
        entryId={entryId}
        timeslot={{ date: '2027-07-26', time: '14:00 - 15:00' }}
        locationId={undefined}
        locale="de"
      />
    </>
  );
};

/** Lets the requests, their answers and the debounce of the stars settle. */
const settle = async (ms = 2000): Promise<void> => {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
};

const openPage = async (): Promise<{ setOnline: (value: boolean) => Promise<void> }> => {
  const { rerender } = render(<Page entryId="block-1" />, { wrapper: server.wrapper });
  await settle();
  return {
    setOnline: async (value): Promise<void> => {
      online = value;
      rerender(<Page entryId="block-1" />);
      await settle();
    },
  };
};

const tap = (name: string): void => {
  fireEvent.click(screen.getByRole('button', { name }));
};
const isOn = (): boolean =>
  screen.getByRole('button', { name: /^Erinner/ }).getAttribute('aria-pressed') === 'true';

describe('the reminder of a block', () => {
  beforeEach(async () => {
    jest.useFakeTimers();
    online = true;
    userId = 'ronja';
    areRemindersOn = true;
    beforeSaving = undefined;
    database.reminders.clear();
    database.stars.clear();
    await Promise.all([starsCollection.preload(), reminderChangesCollection.preload()]);
    flushPersonalData();
    server = createTestTrpc({
      'schedule.reminders.getReminders': () => {
        if (!online) return noNetwork();
        return [...database.reminders].map(([entryId, enabled]) => ({
          entryId,
          entryKind: 'program',
          isOn: enabled,
          isAutomatic: false,
        }));
      },
      'schedule.reminders.getReminderSettings': () => ({
        leadMinutes: 15,
        atStart: true,
        hasPushDevice: true,
      }),
      'pushSwitches.getPushSwitches': () => ({ reminders: areRemindersOn }),
      'schedule.reminders.setReminder': async (input) => {
        await beforeSaving?.();
        const { entryId, enabled } = input as { entryId: string; enabled: boolean };
        database.reminders.set(entryId, enabled);
        if (enabled) database.stars.add(entryId);
        return { entryId, entryKind: 'program', isOn: enabled, isAutomatic: false };
      },
      'schedule.star.updateStars': (input) => {
        const { changes } = input as { changes: { courseId: string; starred: boolean }[] };
        for (const { courseId, starred } of changes) {
          if (starred) database.stars.add(courseId);
          else database.stars.delete(courseId);
        }
        return [...database.stars];
      },
    });
  });

  afterEach(() => jest.useRealTimers());

  it('is on at once without a connection, and reaches the server with the next one', async () => {
    const { setOnline } = await openPage();
    await setOnline(false);

    tap('Erinnern');
    await settle();
    expect(isOn()).toBe(true);
    expect(screen.getByRole('button', { name: 'Aus Favoriten entfernen' })).toBeInTheDocument();
    expect(database.reminders.size).toBe(0);

    await setOnline(true);
    expect(database.reminders).toEqual(new Map([['block-1', true]]));
    expect(isOn()).toBe(true);
    expect(reminderChangesCollection.size).toBe(0);
  });

  it('is sent without waiting for the next tap', async () => {
    await openPage();

    tap('Erinnern');
    await settle(50);

    expect(database.reminders).toEqual(new Map([['block-1', true]]));
  });

  it('is switched off offline and sends only the last choice', async () => {
    database.reminders.set('block-1', true);
    const { setOnline } = await openPage();
    await setOnline(false);

    tap('Erinnerung an');
    tap('Erinnern');
    tap('Erinnerung an');
    await settle();
    expect(isOn()).toBe(false);

    await setOnline(true);
    expect(database.reminders.get('block-1')).toBe(false);
    expect(
      server.calls.filter(({ path }) => path === 'schedule.reminders.setReminder'),
    ).toHaveLength(1);
  });

  it.each([
    ['no answer', noNetwork],
    ['a server error', crash],
  ])('stays on after %s, and is sent when the app is opened again', async (_name, failure) => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    await openPage();
    beforeSaving = failure;
    tap('Erinnern');
    await settle();
    expect(isOn()).toBe(true);
    expect(database.reminders.size).toBe(0);
    const attempts = server.calls.length;
    await settle(60_000);
    expect(server.calls).toHaveLength(attempts);

    beforeSaving = undefined;
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();

    expect(database.reminders.get('block-1')).toBe(true);
    expect(isOn()).toBe(true);
  });

  it('keeps a choice made while the one before it is still on its way', async () => {
    const answer = Promise.withResolvers<void>();
    await openPage();
    beforeSaving = (): Promise<void> => answer.promise;
    tap('Erinnern');
    await settle(50);

    tap('Erinnerung an');
    beforeSaving = undefined;
    answer.resolve();
    await settle();

    expect(isOn()).toBe(false);
    expect(database.reminders.get('block-1')).toBe(false);
  });

  it('does not bring back a star taken off after the reminder was set', async () => {
    const { setOnline } = await openPage();
    await setOnline(false);
    tap('Erinnern');
    tap('Aus Favoriten entfernen');
    tap('Behalten');

    await setOnline(true);

    expect(database.reminders.get('block-1')).toBe(true);
    expect(database.stars.size).toBe(0);
  });

  it('does not bring back that star either when the reminder only gets through later', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { setOnline } = await openPage();
    await setOnline(false);
    tap('Erinnern');
    tap('Aus Favoriten entfernen');
    tap('Behalten');
    act(() => setLocalStar('block-2', true));

    beforeSaving = crash;
    await setOnline(true);
    expect(database.reminders.size).toBe(0);
    expect(database.stars).toEqual(new Set(['block-2']));

    beforeSaving = undefined;
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();

    expect(database.reminders.get('block-1')).toBe(true);
    expect(database.stars).toEqual(new Set(['block-2']));
    expect(screen.getByRole('button', { name: 'Zu Favoriten hinzufügen' })).toBeInTheDocument();
  });

  it('is sent for the person who set it, once they log in again after their session ran out', async () => {
    setLocalReminder({ entryId: 'block-1', entryKind: 'program', enabled: true, userId: 'ronja' });
    flushPersonalData({ keepUnsentChatMessages: true });

    userId = 'someone-else';
    const { setOnline } = await openPage();
    expect(isOn()).toBe(false);
    expect(database.reminders.size).toBe(0);

    userId = 'ronja';
    await setOnline(true);
    expect(isOn()).toBe(true);
    expect(database.reminders.get('block-1')).toBe(true);
  });

  it('is kept when somebody else switches the same block in between', async () => {
    setLocalReminder({ entryId: 'block-1', entryKind: 'program', enabled: true, userId: 'ronja' });
    flushPersonalData({ keepUnsentChatMessages: true });

    userId = 'someone-else';
    const { setOnline } = await openPage();
    tap('Erinnern');
    await settle();
    tap('Erinnerung an');
    await settle();
    expect(database.reminders.get('block-1')).toBe(false);

    userId = 'ronja';
    await setOnline(true);
    expect(database.reminders.get('block-1')).toBe(true);
    expect(reminderChangesCollection.size).toBe(0);
  });

  it('is forgotten on a logout', () => {
    setLocalReminder({ entryId: 'block-1', entryKind: 'program', enabled: true, userId: 'ronja' });

    flushPersonalData({ clearCachedPages: true });

    expect(reminderChangesCollection.size).toBe(0);
  });

  it('says that reminders are turned off, and leads to the push settings', async () => {
    database.reminders.set('block-1', true);
    areRemindersOn = false;
    await openPage();

    expect(screen.getByText(/Erinnerungen sind in den Einstellungen aus/)).toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAttribute('href', '/app/settings/push');
  });

  it('has no hint while reminders are on', async () => {
    database.reminders.set('block-1', true);
    await openPage();

    expect(isOn()).toBe(true);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
