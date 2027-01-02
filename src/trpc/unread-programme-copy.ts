import type { CampScheduleEntryFrontendType } from '@/features/schedule/types/types';
import { PROGRAMME_QUERY_KEY } from '@/trpc/query-persistence';
import type { DehydratedState } from '@tanstack/react-query';
import { dehydrate, QueryClient } from '@tanstack/react-query';

/** Where a phone may hold a copy of the programme that no screen reads. */
const STORAGE_KEY = 'tanstack-db-schedule-entries';

type StoredEntry = CampScheduleEntryFrontendType & { _syncedAt?: unknown };

/** An entry of any age can lie there, and a screen shows a title, a day and a time of each. */
const isUsableEntry = (entry: unknown): entry is StoredEntry => {
  const { id, title, timeslot } = (entry ?? {}) as {
    id?: unknown;
    title?: unknown;
    timeslot?: { date?: unknown; time?: unknown } | null;
  };
  return (
    typeof id === 'string' &&
    typeof title === 'string' &&
    typeof timeslot?.date === 'string' &&
    typeof timeslot.time === 'string'
  );
};

/**
 * Reads that copy as the query the screens show, or `undefined` if it holds nothing usable. It is
 * as old as its newest entry, so a screen never says that it is newer than it is.
 */
export const readUnreadProgrammeCopy = (): DehydratedState['queries'][number] | undefined => {
  try {
    const rows = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<
      string,
      { data?: unknown } | null
    >;
    const stored = Object.values(rows)
      .map((row) => row?.data)
      .filter((entry) => isUsableEntry(entry));
    if (stored.length === 0) return undefined;

    const updatedAt = Math.max(
      1,
      ...stored.map(({ _syncedAt }) => (typeof _syncedAt === 'number' ? _syncedAt : 0)),
    );
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const entries = stored.map(({ _syncedAt, ...entry }) => entry);
    const client = new QueryClient();
    client.setQueryData(PROGRAMME_QUERY_KEY, entries, { updatedAt });
    const [query] = dehydrate(client).queries;
    client.clear();
    return query;
  } catch {
    // blocked storage, or a text that is no copy
    return undefined;
  }
};

/** Frees the megabyte the copy takes from the small space stars and unsent messages share. */
export const removeUnreadProgrammeCopy = (): void => {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // blocked storage holds no copy either
  }
};
