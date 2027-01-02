/**
 * @jest-environment jsdom
 */
import { CACHE_NAMES } from '@/features/service-worker/constants';
import { flushPersonalData } from '@/lib/flush-personal-data';
import { makeQueryClient } from '@/trpc/query-client';
import {
  PERSISTER_THROTTLE_MS,
  serializePersistedClient,
  shouldPersistMutation,
  shouldPersistQuery,
} from '@/trpc/query-persistence';
import { createQueryPersister } from '@/trpc/query-persister';
import type { QueryClient } from '@tanstack/react-query';
import { dehydrate } from '@tanstack/react-query';
import type { Persister } from '@tanstack/react-query-persist-client';
import {
  persistQueryClientRestore,
  persistQueryClientSave,
} from '@tanstack/react-query-persist-client';

let mockIsLeaving = false;
jest.mock('@/trpc/expired-session-link', () => ({
  isLeavingExpiredSession: (): boolean => mockIsLeaving,
}));

const mockRecords = new Map<string, string>();
let mockWrites: string[] = [];
let mockIsStorageFull = false;

const mockAnswer = (result: unknown): { onsuccess?: () => void; result: unknown } => {
  const request: { onsuccess?: () => void; result: unknown } = { result };
  queueMicrotask(() => request.onsuccess?.());
  return request;
};

// jsdom has no IndexedDB; this keeps what the persister relies on: a transaction lands whole or not
jest.mock('@/lib/idb-keyval-store', () => {
  return {
    ...jest.requireActual<object>('@/lib/idb-keyval-store'),
    withKeyvalStore: async (_mode: string, run: (store: unknown) => void): Promise<boolean> => {
      const next = new Map(mockRecords);
      const written: string[] = [];
      run({
        get: (key: string) => mockAnswer(next.get(key)),
        getAll: ({ lower, upper }: { lower: string; upper: string }) =>
          mockAnswer(
            [...next].filter(([key]) => key >= lower && key <= upper).map(([, text]) => text),
          ),
        put: (text: string, key: string) => {
          written.push(key);
          next.set(key, text);
        },
        delete: (key: string) => next.delete(key),
      });
      await Promise.resolve();
      await Promise.resolve();
      if (written.length > 0 && mockIsStorageFull) return false;
      mockWrites.push(...written);
      mockRecords.clear();
      for (const [key, text] of next) mockRecords.set(key, text);
      return true;
    },
  };
});

const PERSONAL = 'conveniat-query-cache-idb';
const PROGRAMME_KEY = [['schedule', 'getScheduleEntries'], { type: 'query' }];
const CHATS_KEY = [['chat', 'chats'], { type: 'query' }];
const PROGRAMME = `conveniat-public-cache:${JSON.stringify(PROGRAMME_KEY)}`;
const DAY = 24 * 60 * 60 * 1000;
const blocks = [{ id: 'block-1' }, { id: 'block-2' }];

const dehydrateOptions = {
  shouldDehydrateQuery: shouldPersistQuery,
  shouldDehydrateMutation: shouldPersistMutation,
};

const clients: QueryClient[] = [];

/** One start of the app: a fresh cache, filled with what the phone holds. */
const startApp = async (): Promise<{
  client: QueryClient;
  save: () => Promise<void>;
  persister: Persister;
}> => {
  const client = makeQueryClient();
  clients.push(client);
  const persister = createQueryPersister();
  await persistQueryClientRestore({ queryClient: client, persister, maxAge: Infinity });
  const save = async (): Promise<void> => {
    const saving = persistQueryClientSave({ queryClient: client, persister, dehydrateOptions });
    await jest.advanceTimersByTimeAsync(PERSISTER_THROTTLE_MS);
    await saving;
  };
  return { client, save, persister };
};

/** A phone that has loaded the programme and a chat, closed again. */
const usePhoneOnce = async (): Promise<void> => {
  const { client, save } = await startApp();
  client.setQueryData(PROGRAMME_KEY, blocks);
  client.setQueryData(CHATS_KEY, ['a chat']);
  await save();
};

/** What a phone holds that last ran a version with a single record for everything. */
const saveAsOneRecord = (timestamp = Date.now()): void => {
  const client = makeQueryClient();
  clients.push(client);
  client.setQueryData(PROGRAMME_KEY, blocks);
  client.setQueryData(CHATS_KEY, ['a chat']);
  const clientState = dehydrate(client, dehydrateOptions);
  mockRecords.set(PERSONAL, serializePersistedClient({ timestamp, buster: '', clientState }));
};

const shown = async (): Promise<{ programme: unknown; chats: unknown }> => {
  const { client } = await startApp();
  return {
    programme: client.getQueryData(PROGRAMME_KEY),
    chats: client.getQueryData(CHATS_KEY),
  };
};

describe('the query cache on the phone', () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['queueMicrotask'] });
    localStorage.clear();
    mockRecords.clear();
    mockWrites = [];
    mockIsStorageFull = false;
    mockIsLeaving = false;
    Object.defineProperty(globalThis, 'IDBKeyRange', {
      configurable: true,
      value: { bound: (lower: string, upper: string) => ({ lower, upper }) },
    });
  });

  afterEach(() => {
    for (const client of clients.splice(0)) client.clear();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('brings everything back on the next start', async () => {
    await usePhoneOnce();
    expect(await shown()).toEqual({ programme: blocks, chats: ['a chat'] });
  });

  it('keeps the programme, and nothing else, once the session ended', async () => {
    await usePhoneOnce();
    expect(mockRecords.get(PROGRAMME)).not.toContain('a chat');
    mockRecords.delete(PERSONAL);

    expect(await shown()).toEqual({ programme: blocks, chats: undefined });
  });

  it.each([
    [['emergency', 'getAlertSettings'], { type: 'query' }],
    [['map', 'getMapAnnotations'], { input: { locale: 'fr' }, type: 'query' }],
    [['appContent', 'getDashboardConfig'], { input: { locale: 'fr' }, type: 'query' }],
  ])('keeps what is the same for everybody: %s', async (...queryKey) => {
    const { client, save } = await startApp();
    client.setQueryData(queryKey, 'public');
    await save();
    mockRecords.delete(PERSONAL);

    const { client: next } = await startApp();
    expect(next.getQueryData(queryKey)).toBe('public');
  });

  it('does not keep the emergency cards, whose documents depend on the groups', async () => {
    const cardsKey = [['emergency', 'getEmergencyCards'], { type: 'query' }];
    const { client, save } = await startApp();
    client.setQueryData(cardsKey, ['a card']);
    await save();
    mockRecords.delete(PERSONAL);

    const { client: next } = await startApp();
    expect(next.getQueryData(cardsKey)).toBeUndefined();
  });

  it('keeps the programme on a phone left unopened for longer than the personal data lasts', async () => {
    await usePhoneOnce();
    jest.setSystemTime(Date.now() + 8 * DAY);

    expect(await shown()).toEqual({ programme: blocks, chats: undefined });
  });

  it('loses only the record that cannot be read', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await usePhoneOnce();
    const programme = mockRecords.get(PROGRAMME) ?? '';

    mockRecords.set(PROGRAMME, '{"json":');
    expect(await shown()).toEqual({ programme: undefined, chats: ['a chat'] });

    mockRecords.set(PROGRAMME, programme);
    mockRecords.set(PERSONAL, '{"json":');
    expect(await shown()).toEqual({ programme: blocks, chats: undefined });
  });

  it('writes the programme only when it changed', async () => {
    await usePhoneOnce();
    const { client, save } = await startApp();
    mockWrites = [];

    client.setQueryData(CHATS_KEY, ['a chat', 'another']);
    await save();
    expect(mockWrites).toEqual([PERSONAL]);

    // the server sent the same programme again, so it is as new as now
    client.setQueryData(PROGRAMME_KEY, blocks, { updatedAt: Date.now() + 1 });
    await save();
    expect(mockWrites).toEqual([PERSONAL, PROGRAMME, PERSONAL]);
  });

  it('forgets a deleted block, though the list stays as old as it was', async () => {
    await usePhoneOnce();
    const { client, save } = await startApp();
    const updatedAt = client.getQueryState(PROGRAMME_KEY)?.dataUpdatedAt ?? 0;
    client.setQueryData(PROGRAMME_KEY, [blocks[0]], { updatedAt });
    await save();

    expect(await shown()).toMatchObject({ programme: [blocks[0]] });
  });

  it('still knows after a restart that the programme is outdated', async () => {
    await usePhoneOnce();
    const { client, save } = await startApp();
    await client.invalidateQueries({ queryKey: PROGRAMME_KEY });
    await save();

    const { client: next } = await startApp();
    expect(next.getQueryState(PROGRAMME_KEY)?.isInvalidated).toBe(true);
  });

  it('keeps the programme when the cache is emptied on logout', async () => {
    await usePhoneOnce();
    const { client, save } = await startApp();
    client.clear();
    await save();

    expect(await shown()).toEqual({ programme: blocks, chats: undefined });
  });

  it('does not write back what the ended session left in memory', async () => {
    const { client, save } = await startApp();
    client.setQueryData(PROGRAMME_KEY, blocks);
    client.setQueryData(CHATS_KEY, ['a chat']);
    await save();

    flushPersonalData({ keepUnsentChatMessages: true });
    await save();
    expect(mockRecords.get(PERSONAL)).not.toContain('a chat');

    await jest.advanceTimersByTimeAsync(1);
    client.setQueryData(CHATS_KEY, ['a chat of the next person']);
    await save();
    expect(await shown()).toEqual({ programme: blocks, chats: ['a chat of the next person'] });
  });

  it('does not save a chat that gets a message while the session is being left', async () => {
    const { client, save } = await startApp();
    client.setQueryData(PROGRAMME_KEY, blocks);
    client.setQueryData(CHATS_KEY, ['a chat']);
    await save();

    flushPersonalData({ keepUnsentChatMessages: true });
    mockIsLeaving = true;
    await jest.advanceTimersByTimeAsync(1);
    client.setQueryData(CHATS_KEY, ['a chat', 'a late message']);
    await save();

    mockIsLeaving = false;
    expect(await shown()).toEqual({ programme: blocks, chats: undefined });
  });

  it('does not show what an ended session left on the phone', async () => {
    await usePhoneOnce();
    const leftBehind = mockRecords.get(PERSONAL) ?? '';
    flushPersonalData({ keepUnsentChatMessages: true });
    mockRecords.set(PERSONAL, leftBehind);

    expect(await shown()).toEqual({ programme: blocks, chats: undefined });
  });

  it('tries again with the next save when the storage was full', async () => {
    const { client, save } = await startApp();
    client.setQueryData(PROGRAMME_KEY, blocks);
    mockIsStorageFull = true;
    await save();
    expect(mockRecords.size).toBe(0);

    mockIsStorageFull = false;
    await save();
    expect(await shown()).toMatchObject({ programme: blocks });
  });

  it('saves the last of several quick changes, a second after the first', async () => {
    const { client, persister } = await startApp();
    const saveNow = (): Promise<void> =>
      persistQueryClientSave({ queryClient: client, persister, dehydrateOptions });
    for (const chat of ['first', 'second', 'third']) {
      client.setQueryData(CHATS_KEY, [chat]);
      void saveNow();
    }
    await jest.advanceTimersByTimeAsync(PERSISTER_THROTTLE_MS - 1);
    expect(mockRecords.get(PERSONAL)).toContain('first');

    await jest.advanceTimersByTimeAsync(1);
    expect(mockRecords.get(PERSONAL)).toContain('third');
    expect(mockWrites).toHaveLength(2);
  });

  describe('found in a single record', () => {
    it('moves the programme out before the session can end', async () => {
      saveAsOneRecord();
      expect(await shown()).toEqual({ programme: blocks, chats: ['a chat'] });
      mockRecords.delete(PERSONAL);

      expect(await shown()).toEqual({ programme: blocks, chats: undefined });
    });

    it('keeps the programme of a record too old for the personal data', async () => {
      saveAsOneRecord(Date.now() - 8 * DAY);
      expect(await shown()).toEqual({ programme: blocks, chats: undefined });
    });
  });

  describe('while pages of another build are on the phone', () => {
    let cacheNames: string[];

    beforeEach(() => {
      cacheNames = ['pages-cache-another-build', CACHE_NAMES.PAGES];
      Object.defineProperty(globalThis, 'caches', {
        configurable: true,
        value: { keys: () => Promise.resolve(cacheNames) },
      });
    });

    afterEach(() => {
      Reflect.deleteProperty(globalThis, 'caches');
    });

    it('leaves the programme where those pages look for it, until they are gone', async () => {
      saveAsOneRecord();
      const { client, save } = await startApp();
      await save();
      expect(mockRecords.get(PERSONAL)).toContain('block-1');
      expect(mockRecords.get(PROGRAMME)).toContain('block-1');

      cacheNames = [CACHE_NAMES.PAGES];
      client.setQueryData(CHATS_KEY, ['another chat']);
      await save();
      expect(mockRecords.get(PERSONAL)).not.toContain('block-1');
      expect(await shown()).toEqual({ programme: blocks, chats: ['another chat'] });
    });

    it('takes over a newer programme such a page has loaded', async () => {
      await usePhoneOnce();
      jest.setSystemTime(Date.now() + DAY);
      const client = makeQueryClient();
      clients.push(client);
      client.setQueryData(PROGRAMME_KEY, [{ id: 'block-3' }]);
      const clientState = dehydrate(client, dehydrateOptions);
      mockRecords.set(
        PERSONAL,
        serializePersistedClient({ timestamp: Date.now(), buster: '', clientState }),
      );

      expect(await shown()).toMatchObject({ programme: [{ id: 'block-3' }] });
      expect(mockRecords.get(PROGRAMME)).toContain('block-3');
    });
  });

  describe('with a copy of the programme that no screen reads', () => {
    const COPY = 'tanstack-db-schedule-entries';
    const SYNCED_AT = 1_700_000_000_000;
    const entry = {
      id: 'block-4',
      title: 'Lagerfeuer',
      timeslot: { date: '2027-07-20', time: '20:00 - 21:00' },
    };
    const saveCopy = (): void => {
      const stored = {
        's:block-4': { versionKey: 'a', data: { ...entry, _syncedAt: SYNCED_AT } },
        's:block-5': { versionKey: 'b', data: { id: 'block-5', title: 'Ohne Zeit' } },
      };
      localStorage.setItem(COPY, JSON.stringify(stored));
    };

    it('shows it when the phone holds no other, as old as it is', async () => {
      saveCopy();
      const { client } = await startApp();
      expect(client.getQueryData(PROGRAMME_KEY)).toEqual([entry]);
      expect(client.getQueryState(PROGRAMME_KEY)?.dataUpdatedAt).toBe(SYNCED_AT);
      expect(localStorage.getItem(COPY)).toBeNull();

      expect(await shown()).toMatchObject({ programme: [entry] });
    });

    it('keeps it until the programme is saved elsewhere', async () => {
      saveCopy();
      mockIsStorageFull = true;
      expect(await shown()).toMatchObject({ programme: [entry] });
      expect(localStorage.getItem(COPY)).not.toBeNull();

      mockIsStorageFull = false;
      expect(await shown()).toMatchObject({ programme: [entry] });
      expect(localStorage.getItem(COPY)).toBeNull();
    });

    it('frees its space when the phone holds the programme already', async () => {
      await usePhoneOnce();
      saveCopy();
      expect(await shown()).toMatchObject({ programme: blocks });
      expect(localStorage.getItem(COPY)).toBeNull();
    });

    it.each(['{}', 'null', 'no copy'])('frees the space of a useless one: %s', async (text) => {
      localStorage.setItem(COPY, text);
      expect(await shown()).toMatchObject({ programme: undefined });
      expect(localStorage.getItem(COPY)).toBeNull();
    });
  });

  it('keeps the programme in memory however long the app stays open, and still refreshes it', () => {
    const client = makeQueryClient();
    clients.push(client);
    expect(client.getQueryDefaults(PROGRAMME_KEY)).toMatchObject({
      gcTime: Infinity,
      refetchOnWindowFocus: true,
    });
  });
});
