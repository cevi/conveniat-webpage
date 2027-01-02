import { CACHE_NAMES, cacheNamesOfAllBuilds } from '@/features/service-worker/constants';
import { readPersonalDataFlushedAt } from '@/lib/flush-personal-data';
import {
  PERSONAL_QUERY_CACHE_KEY,
  PUBLIC_QUERY_CACHE_PREFIX,
  withKeyvalStore,
} from '@/lib/idb-keyval-store';
import { isLeavingExpiredSession } from '@/trpc/expired-session-link';
import {
  deserializePersistedClient,
  isPublicQuery,
  PERSISTED_QUERY_CACHE_MAX_AGE,
  PERSISTER_THROTTLE_MS,
  PROGRAMME_QUERY_KEY,
  serializePersistedClient,
} from '@/trpc/query-persistence';
import { readUnreadProgrammeCopy, removeUnreadProgrammeCopy } from '@/trpc/unread-programme-copy';
import { hashKey } from '@tanstack/react-query';
import type { PersistedClient, Persister } from '@tanstack/react-query-persist-client';

type PersistedQuery = PersistedClient['clientState']['queries'][number];

const toPersistedClient = (queries: PersistedQuery[]): PersistedClient => ({
  timestamp: Date.now(),
  buster: '',
  clientState: { queries, mutations: [] },
});

/**
 * Keeps the personal queries answered since personal data was last flushed. A refused call flushes
 * it while the cache in memory still holds, or is just being filled with, what belonged to the
 * session that ended, and the page goes on saving until it has left. A chat message that arrives
 * in that time makes an old chat look new, so none counts until the page has left.
 */
const ofCurrentSession = (queries: PersistedQuery[]): PersistedQuery[] => {
  if (isLeavingExpiredSession()) return [];
  const flushedAt = Number(readPersonalDataFlushedAt() ?? 0);
  return queries.filter(
    ({ queryKey, state }) => !isPublicQuery(queryKey) && state.dataUpdatedAt > flushedAt,
  );
};

/**
 * Whether the service worker may still answer with saved pages of another build. Without a
 * connection it does so after a release, until the worker of this build has taken over.
 */
const hasPagesOfAnotherBuild = async (): Promise<boolean> => {
  try {
    const names = await cacheNamesOfAllBuilds('PAGES');
    return names.some((name) => name !== CACHE_NAMES.PAGES);
  } catch {
    // no Cache API, so no saved pages either
    return false;
  }
};

/** The stored texts: the personal record, and the public ones, one per query. */
const readRecords = async (): Promise<{ personal: string | undefined; shared: string[] }> => {
  let personal: string | undefined;
  let shared: string[] = [];
  await withKeyvalStore('readonly', (store) => {
    const personalRequest = store.get(PERSONAL_QUERY_CACHE_KEY);
    personalRequest.onsuccess = (): void => {
      personal = personalRequest.result as string | undefined;
    };
    const sharedRequest = store.getAll(
      IDBKeyRange.bound(PUBLIC_QUERY_CACHE_PREFIX, `${PUBLIC_QUERY_CACHE_PREFIX}\uFFFF`),
    );
    sharedRequest.onsuccess = (): void => {
      shared = sharedRequest.result as string[];
    };
  });
  return { personal, shared };
};

/**
 * Keeps the query cache in IndexedDB. Each public query, see {@link isPublicQuery}, has a record
 * of its own that outlives a logout, an expired session and the age limit, and is written only when
 * it changed. Everything else shares the personal record, which `flushPersonalData` deletes.
 *
 * The pages of another build may know only the personal record, so it holds the public queries as
 * well for as long as such pages are on the phone, see {@link hasPagesOfAnotherBuild}.
 */
export const createQueryPersister = (): Persister => {
  /** What each public record holds, by the hash of its query. */
  const saved = new Map<string, PersistedQuery['state']>();
  let waiting: PersistedClient | undefined;
  let isSaving = false;

  const hasChanged = ({ queryHash, state }: PersistedQuery): boolean => {
    const before = saved.get(queryHash);
    return (
      before === undefined ||
      // a deleted block leaves the list without changing its age, see `useForgetDeletedEntry`
      before.data !== state.data ||
      before.dataUpdatedAt !== state.dataUpdatedAt ||
      // a language switch marks the list as outdated
      before.isInvalidated !== state.isInvalidated
    );
  };

  /** Writes public queries, and the personal record if there is one, all of them or none. */
  const write = async (shared: PersistedQuery[], personal?: PersistedClient): Promise<void> => {
    const isWritten = await withKeyvalStore('readwrite', (store) => {
      for (const query of shared) {
        store.put(
          serializePersistedClient(toPersistedClient([query])),
          `${PUBLIC_QUERY_CACHE_PREFIX}${query.queryHash}`,
        );
      }
      if (personal !== undefined) {
        store.put(serializePersistedClient(personal), PERSONAL_QUERY_CACHE_KEY);
      }
    });
    // one that failed counts as changed, and goes with the next save
    if (isWritten) for (const { queryHash, state } of shared) saved.set(queryHash, state);
  };

  const save = async (client: PersistedClient): Promise<void> => {
    const { queries } = client.clientState;
    const shared = queries.filter((query) => isPublicQuery(query.queryKey));
    const isReadByAnotherBuild = await hasPagesOfAnotherBuild();
    await write(
      shared.filter((query) => hasChanged(query)),
      {
        ...client,
        clientState: {
          ...client.clientState,
          queries: [...(isReadByAnotherBuild ? shared : []), ...ofCurrentSession(queries)],
        },
      },
    );
  };

  return {
    persistClient: async (client): Promise<void> => {
      waiting = client;
      if (isSaving) return;
      isSaving = true;
      try {
        while (waiting !== undefined) {
          const next: PersistedClient = waiting;
          waiting = undefined;
          await Promise.all([
            save(next),
            new Promise((resolve) => setTimeout(resolve, PERSISTER_THROTTLE_MS)),
          ]);
        }
      } finally {
        isSaving = false;
      }
    },

    restoreClient: async (): Promise<PersistedClient> => {
      const records = await readRecords();
      const shared = records.shared.flatMap(
        (text) => deserializePersistedClient(text).clientState.queries,
      );
      for (const { queryHash, state } of shared) saved.set(queryHash, state);

      const personal =
        records.personal === undefined ? undefined : deserializePersistedClient(records.personal);
      const personalQueries = personal?.clientState.queries ?? [];
      // A personal record written by another build may hold public queries, or newer answers to
      // them. They move now: an expired session may delete that record before anything is saved.
      const moved = personalQueries.filter(
        ({ queryKey, queryHash, state }) =>
          isPublicQuery(queryKey) &&
          state.dataUpdatedAt > (saved.get(queryHash)?.dataUpdatedAt ?? -1),
      );

      const programmeHash = hashKey(PROGRAMME_QUERY_KEY);
      const hasProgramme = [...shared, ...moved].some((query) => query.queryHash === programmeHash);
      const unread = hasProgramme ? undefined : readUnreadProgrammeCopy();
      if (unread !== undefined) moved.push(unread);

      if (moved.length > 0) await write(moved);
      // the copy goes once the phone holds the programme elsewhere, or if it is of no use
      if (saved.has(programmeHash) || (!hasProgramme && unread === undefined)) {
        removeUnreadProgrammeCopy();
      }

      const isExpired = Date.now() - (personal?.timestamp ?? 0) > PERSISTED_QUERY_CACHE_MAX_AGE;
      return toPersistedClient([
        ...shared.filter(({ queryHash }) => !moved.some((query) => query.queryHash === queryHash)),
        ...moved,
        ...(isExpired ? [] : ofCurrentSession(personalQueries)),
      ]);
    },

    removeClient: async (): Promise<void> => {
      await withKeyvalStore('readwrite', (store) => {
        store.delete(PERSONAL_QUERY_CACHE_KEY);
      });
    },
  };
};
