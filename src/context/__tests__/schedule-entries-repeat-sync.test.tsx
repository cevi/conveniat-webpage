/**
 * @jest-environment jsdom
 */

import { ScheduleEntriesProvider, useScheduleEntries } from '@/context/schedule-entries-context';
import type { CampScheduleEntryFrontendType } from '@/features/schedule/types/types';
import { readPreference } from '@/lib/preferences';
import { scheduleEntriesCollection } from '@/lib/tanstack-db';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';

const makeEntries = (title = 'Tagesstart'): CampScheduleEntryFrontendType[] =>
  ['quartier-kitsune', 'hof-cevi-uster', 'hof-zueri-11'].map((id) => ({
    id,
    title: `${title} ${id}`,
    description: { root: { type: 'root', children: [{ text: 'Treffpunkt beim Hof' }] } },
    timeslot: { date: '2027-07-26T00:00:00.000Z', time: '07:00 - 07:30' },
  })) as unknown as CampScheduleEntryFrontendType[];

const wrapper = ({ children }: { children: ReactNode }): React.JSX.Element => (
  <ScheduleEntriesProvider>{children}</ScheduleEntriesProvider>
);

/** Lets the collection settle the writes of the sync. */
const settle = async (): Promise<void> => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
};

// The mocked suite in schedule-entries-sync.test.tsx hands the sync plain objects. Rows of the
// real collection carry TanStack DB's virtual props, which made every entry look changed.
describe('schedule sync against the real collection', () => {
  beforeEach(async () => {
    await scheduleEntriesCollection.preload();
    const ids = [...scheduleEntriesCollection.state.keys()];
    if (ids.length > 0) scheduleEntriesCollection.delete(ids);
    await settle();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('writes nothing when the server sends the same entries again', async () => {
    const { result } = renderHook(() => useScheduleEntries(), { wrapper });
    act(() => result.current.syncFromServer(makeEntries(), Date.now()));
    await settle();
    expect(scheduleEntriesCollection.state.size).toBe(3);

    const insert = jest.spyOn(scheduleEntriesCollection, 'insert');
    const update = jest.spyOn(scheduleEntriesCollection, 'update');
    act(() => result.current.syncFromServer(makeEntries(), Date.now()));
    await settle();

    expect(insert).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it('still writes an entry whose content changed', async () => {
    const { result } = renderHook(() => useScheduleEntries(), { wrapper });
    act(() => result.current.syncFromServer(makeEntries(), Date.now()));
    await settle();

    const update = jest.spyOn(scheduleEntriesCollection, 'update');
    act(() => result.current.syncFromServer(makeEntries('Tagesschluss'), Date.now()));
    await settle();

    expect(update).toHaveBeenCalledTimes(1);
    expect(scheduleEntriesCollection.get('hof-zueri-11')?.title).toBe('Tagesschluss hof-zueri-11');
  });

  it('keeps when the server sent the entries, also when nothing in them changed', async () => {
    const { result } = renderHook(() => useScheduleEntries(), { wrapper });
    act(() => result.current.syncFromServer(makeEntries(), 1000));
    await settle();
    expect(readPreference('programme-fetched-at')).toBe(1000);

    act(() => result.current.syncFromServer(makeEntries(), 2000));
    await settle();
    expect(readPreference('programme-fetched-at')).toBe(2000);
  });

  it('keeps the older time when the storage is full and the entries could not be stored', async () => {
    const { result } = renderHook(() => useScheduleEntries(), { wrapper });
    act(() => result.current.syncFromServer(makeEntries(), 1000));
    await settle();

    jest.spyOn(console, 'error').mockImplementation(() => {});
    // room for the small preferences, but not for the programme
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const setItem = Storage.prototype.setItem;
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key: string,
      value: string,
    ) {
      if (key === 'tanstack-db-schedule-entries') throw new Error('QuotaExceededError');
      setItem.call(this, key, value);
    });
    act(() => result.current.syncFromServer(makeEntries('Tagesschluss'), 2000));
    await settle();

    expect(readPreference('programme-fetched-at')).toBe(1000);
  });
});
