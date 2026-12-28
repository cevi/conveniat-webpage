import { CACHE_NAMES } from '@/features/service-worker/constants';
import { offlineRegistry } from '@/features/service-worker/offline-support/offline-registry';
import { realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

/**
 * Runs the real worker with the real Serwist, so these tests also see in which order `sw.ts` wires
 * the two together. Only the browser around it is a stand-in: Cache Storage, IndexedDB, network.
 */

const ORIGIN = 'https://conveniat27.ch';
const DAY = 24 * 60 * 60 * 1000;
const TILES = 'https://vectortiles0.geo.admin.ch/tiles/ch.swisstopo.base.vt/v1.0.0';

const absoluteUrl = (key: RequestInfo | URL): string =>
  new URL(key instanceof Request ? key.url : key, ORIGIN).href;

const cacheStore = new Map<string, Map<string, Response>>();

const openCache = (name: string): Cache => {
  const entries = cacheStore.get(name) ?? new Map<string, Response>();
  cacheStore.set(name, entries);
  return {
    match: (key: RequestInfo) => Promise.resolve(entries.get(absoluteUrl(key))?.clone()),
    put: (key: RequestInfo, response: Response) => {
      entries.set(absoluteUrl(key), response);
      return Promise.resolve();
    },
    delete: (key: RequestInfo) => Promise.resolve(entries.delete(absoluteUrl(key))),
    keys: () => Promise.resolve([...entries.keys()].map((url) => new Request(url))),
  } as unknown as Cache;
};

interface TimestampEntry {
  id: string;
  timestamp: number;
}

interface TimestampCursor {
  value: TimestampEntry;
  delete: () => void;
  continue: () => Promise<TimestampCursor | undefined>;
}

/** The part of `idb` Serwist keeps the age of its cache entries with, newest entry first. */
const openTimestampDatabase = (): unknown => {
  const rows = new Map<string, TimestampEntry>();
  const openCursor = (): Promise<TimestampCursor | undefined> => {
    const newestFirst = [...rows.values()].toSorted((a, b) => b.timestamp - a.timestamp);
    const cursorAt = (index: number): TimestampCursor | undefined => {
      const value = newestFirst[index];
      if (value === undefined) return undefined;
      return {
        value,
        delete: () => rows.delete(value.id),
        continue: () => Promise.resolve(cursorAt(index + 1)),
      };
    };
    return Promise.resolve(cursorAt(0));
  };
  return {
    transaction: () => ({
      store: {
        put: (row: TimestampEntry) => Promise.resolve(rows.set(row.id, row)),
        index: () => ({ openCursor }),
      },
      done: Promise.resolve(),
    }),
  };
};

const network = jest.fn((request: RequestInfo | URL) =>
  Promise.resolve(new Response(`network: ${absoluteUrl(request)}`)),
);

let answerFetch: (event: FetchEvent) => void;

/** Requests a map file the way MapLibre does, and waits until the worker is done with it. */
const requestFile = async (url: string): Promise<string> => {
  let answer: Promise<Response> | undefined;
  const background: Promise<unknown>[] = [];
  const event = Object.assign(new FetchEvent('fetch', { request: new Request(url) }), {
    request: new Request(url, { mode: 'cors' }),
    clientId: 'maplibre-worker',
    resultingClientId: '',
    respondWith: (response: Promise<Response>): void => {
      answer = response;
    },
    waitUntil: (work: Promise<unknown>): void => {
      background.push(work);
    },
  });
  answerFetch(event);
  if (answer === undefined) throw new Error(`the worker did not answer ${url}`);
  const response = await answer;
  const body = response.type === 'error' ? 'network error' : await response.text();
  // work can add more work while it runs
  for (const work of background) await work;
  return body;
};

const browsedTile = (index: number): string => `${TILES}/16/${index}/1.pbf`;

const setOnline = (onLine: boolean): void => {
  Object.defineProperty(globalThis, 'navigator', { value: { onLine }, configurable: true });
};

describe('map files in the service worker', () => {
  let campFiles: string[];

  beforeAll(async () => {
    // only Serwist depends on `idb`, so it resolves from there and not from this file
    const serwistPackage = realpathSync(path.resolve('node_modules/serwist/package.json'));
    const idb = createRequire(serwistPackage).resolve('idb');
    jest.doMock(idb, () => ({
      openDB: (): Promise<unknown> => Promise.resolve(openTimestampDatabase()),
      deleteDB: (): Promise<void> => Promise.resolve(),
    }));

    class ExtendableEventStub extends Event {}
    Object.assign(globalThis, {
      self: globalThis,
      location: new URL(`${ORIGIN}/sw.js`),
      __WB_DISABLE_DEV_LOGS: true,
      ExtendableEvent: ExtendableEventStub,
      FetchEvent: class extends ExtendableEventStub {},
      caches: {
        open: (name: string) => Promise.resolve(openCache(name)),
        match: (key: RequestInfo, { cacheName = '' }: MultiCacheQueryOptions = {}) =>
          openCache(cacheName).match(key),
      },
      clients: { matchAll: () => Promise.resolve([]), get: () => Promise.resolve() },
      skipWaiting: () => Promise.resolve(),
      addEventListener: (type: string, listener: (event: FetchEvent) => void): void => {
        if (type === 'fetch') answerFetch = listener;
      },
      fetch: network,
    });
    jest.spyOn(console, 'log').mockImplementation();

    await import('@/features/service-worker/sw');
    campFiles = offlineRegistry.getPrecacheAssets();
  });

  beforeEach(() => {
    cacheStore.clear();
    network.mockClear();
    setOnline(true);
  });

  afterEach(() => {
    jest.spyOn(Date, 'now').mockRestore();
  });

  it('answers downloaded files from the cache while online, whichever tile server is asked', async () => {
    const downloads = openCache(CACHE_NAMES.MAP_TILES);
    for (const url of campFiles) await downloads.put(url, new Response(`downloaded: ${url}`));

    for (const url of campFiles) {
      for (const server of ['vectortiles0', 'vectortiles4']) {
        const body = await requestFile(url.replace('vectortiles0', server));
        expect(body).toBe(`downloaded: ${url}`);
      }
    }
    expect(network).not.toHaveBeenCalled();
  });

  it('keeps the camp map when the tiles someone browsed expire', async () => {
    const start = Date.now();
    // looked at online, before or without the download: the worker itself puts them in the cache
    for (const url of campFiles) await requestFile(url);
    await requestFile(browsedTile(0));

    jest.spyOn(Date, 'now').mockReturnValue(start + 31 * DAY);
    await Promise.all(
      Array.from({ length: 1100 }, (_, index) => requestFile(browsedTile(index + 1))),
    );
    await requestFile(browsedTile(1101));

    network.mockClear();
    for (const url of campFiles) await requestFile(url);
    expect(network).not.toHaveBeenCalled();

    const browsed = cacheStore.get(CACHE_NAMES.MAP_TILES_BROWSED);
    expect(browsed?.size).toBe(1000);
    expect(browsed?.has(browsedTile(0))).toBe(false);
  });

  it('shows a browsed tile again offline', async () => {
    const online = await requestFile(browsedTile(7));
    setOnline(false);

    await expect(requestFile(browsedTile(7))).resolves.toBe(online);
    await expect(requestFile(browsedTile(8))).resolves.toBe('network error');
  });

  it('refuses caching rules that come after Serwist was built', () => {
    expect(() => offlineRegistry.register('late', { runtimeCaching: [] })).toThrow('createSerwist');
  });
});
