import { CACHE_NAMES } from '@/features/service-worker/constants';
import { answerBuildStatus } from '@/features/service-worker/offline-support/build-skew-reporting';
import { cachePageAndScrape } from '@/features/service-worker/offline-support/prefetch';
import { pruneUnusedStaticFiles } from '@/features/service-worker/offline-support/static-file-pruning';

const NEW_BUILD = '1_65_0-bbbbbbbb';
jest.mock('@/config/deployment-id', () => ({ deploymentId: '1_65_0-bbbbbbbb' }));
const OLD_BUILD = '1_64_0-aaaaaaaa';

const ORIGIN = 'https://conveniat27.ch';
const SHARED = '/_next/static/chunks/0lrci0jh8m-rr.js';
const OLD_ONLY = '/_next/static/chunks/2mt8f1jcfrrg1.js';
const NEW_ONLY = '/_next/static/chunks/35l25y1h5uzn_.js';
const MAP_STYLE = '/vector-map/base_style.json';
const PRECACHE = 'serwist-precache-v2-https://conveniat27.ch/';

interface Entry {
  url: string;
  body: string;
  type: string;
}

const hrefOf = (key: RequestInfo | URL): string =>
  new URL(key instanceof Request ? key.url : String(key), ORIGIN).href;

/** An in-memory Cache Storage that honours `ignoreSearch` and returns the oldest match. */
const inMemoryCaches = (): { storage: CacheStorage; entries: Map<string, Entry[]> } => {
  const entries = new Map<string, Entry[]>();
  const matches = (key: RequestInfo | URL, options?: CacheQueryOptions) => {
    const comparable = (href: string): string =>
      options?.ignoreSearch === true ? (href.split('?')[0] ?? '') : href;
    return (entry: Entry): boolean => comparable(entry.url) === comparable(hrefOf(key));
  };
  const answer = (entry?: Entry): Response | undefined =>
    entry && new Response(entry.body, { headers: { 'content-type': entry.type } });
  const open = (name: string): Promise<Cache> => {
    if (!entries.has(name)) entries.set(name, []);
    const read = (): Entry[] => entries.get(name) ?? [];
    return Promise.resolve({
      match: (key: RequestInfo | URL, options?: CacheQueryOptions) =>
        Promise.resolve(answer(read().find((entry) => matches(key, options)(entry)))),
      put: async (key: RequestInfo | URL, response: Response) => {
        const type = response.headers.get('content-type') ?? '';
        const entry = { url: hrefOf(key), body: await response.text(), type };
        entries.set(name, [...read().filter(({ url }) => url !== entry.url), entry]);
      },
      delete: (key: RequestInfo | URL, options?: CacheQueryOptions) => {
        const isMatch = matches(key, options);
        const left = read().filter((entry) => !isMatch(entry));
        const deleted = left.length < read().length;
        entries.set(name, left);
        return Promise.resolve(deleted);
      },
      keys: () => Promise.resolve(read().map(({ url }) => new Request(url))),
    } as unknown as Cache);
  };
  const storage = {
    open,
    match: (key: RequestInfo | URL, options?: CacheQueryOptions) =>
      Promise.resolve(answer([...entries.values()].flat().find(matches(key, options)))),
  } as unknown as CacheStorage;
  return { storage, entries };
};

/** A page as Next.js renders it: tags carry the build, the Flight stream does not. */
const pageOf = (build: string, chunks: string[]): string =>
  chunks
    .map(
      (chunk) =>
        `<script src="${chunk}?dpl=${build}"></script>` +
        `<script>self.__next_f.push([1,"${chunk.replace('/_next/', '')}"])</script>`,
    )
    .join('');

const store = async (name: string, url: string, body: string, type: string): Promise<void> => {
  const cache = await caches.open(name);
  await cache.put(url, new Response(body, { headers: { 'content-type': type } }));
};

const storeFile = (url: string, name: string = CACHE_NAMES.OFFLINE_ASSETS): Promise<void> =>
  store(name, url, 'chunk', 'application/javascript');
const storePage = (path: string, build: string, chunks: string[]): Promise<void> =>
  store(CACHE_NAMES.PAGES, path, pageOf(build, chunks), 'text/html');

describe('static files of the offline download across releases', () => {
  const OriginalRequest = globalThis.Request;
  const originalCaches = globalThis.caches;
  const originalFetch = globalThis.fetch;
  const originalNavigator = globalThis.navigator;
  let entries: Map<string, Entry[]>;
  let openPages: { id: string; postMessage: jest.Mock }[];
  /** What the server answers for a static file. */
  let staticFile: () => Response;
  /** The files the page the server renders now names. */
  let renderedChunks: string[];

  beforeEach(() => {
    const memory = inMemoryCaches();
    globalThis.caches = memory.storage;
    entries = memory.entries;
    openPages = [];
    staticFile = (): Response =>
      new Response('chunk', { headers: { 'content-type': 'application/javascript' } });
    renderedChunks = [SHARED, NEW_ONLY];
    // A worker resolves a relative request URL against its origin; Node throws instead.
    globalThis.Request = class extends OriginalRequest {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        super(typeof input === 'string' ? new URL(input, ORIGIN) : input, init);
      }
    };
    globalThis.fetch = jest.fn((input: string) => {
      const url = new URL(input, ORIGIN);
      if (url.pathname.startsWith('/_next/static/')) return Promise.resolve(staticFile());
      const isRsc = url.searchParams.has('_rsc');
      return Promise.resolve(
        new Response(pageOf(NEW_BUILD, renderedChunks), {
          headers: { 'content-type': isRsc ? 'text/x-component' : 'text/html' },
        }),
      );
    }) as typeof fetch;
    const define = (name: string, value: unknown): void => {
      Object.defineProperty(globalThis, name, { value, configurable: true });
    };
    define('location', new URL(ORIGIN));
    define('navigator', { onLine: true });
    define('self', {
      registration: { installing: null, waiting: null },
      clients: { matchAll: () => Promise.resolve(openPages) },
    });
    for (const level of ['log', 'warn', 'error'] as const) {
      jest.spyOn(console, level).mockImplementation(() => {});
    }
  });

  afterEach(() => {
    globalThis.caches = originalCaches;
    globalThis.fetch = originalFetch;
    globalThis.Request = OriginalRequest;
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      configurable: true,
    });
    Reflect.deleteProperty(globalThis, 'location');
    Reflect.deleteProperty(globalThis, 'self');
    jest.restoreAllMocks();
  });

  const offlineAssets = (): string[] =>
    (entries.get(CACHE_NAMES.OFFLINE_ASSETS) ?? []).map(({ url }) => url.slice(ORIGIN.length));
  const paths = (): string[] => offlineAssets().map((url) => url.split('?')[0] ?? '');
  const fetchedStaticFiles = (): string[] =>
    (globalThis.fetch as jest.Mock).mock.calls
      .map(([url]) => String(url))
      .filter((url) => url.startsWith('/_next/static/'));

  let pageCount = 0;
  /** Opens a page, which reports its build unless its bundle does not know how to. */
  const open = async (build?: string): Promise<void> => {
    const page = { id: `page-${pageCount++}`, postMessage: jest.fn() };
    openPages.push(page);
    await answerBuildStatus(page as unknown as Client, build);
  };

  describe('downloading a page', () => {
    it('fetches a file once and stores it without the build it was asked for with', async () => {
      await cachePageAndScrape('/app/dashboard');

      expect(fetchedStaticFiles().toSorted()).toEqual(
        [`${SHARED}?dpl=${NEW_BUILD}`, `${NEW_ONLY}?dpl=${NEW_BUILD}`].toSorted(),
      );
      expect(offlineAssets().toSorted()).toEqual([SHARED, NEW_ONLY].toSorted());
    });

    it.each([
      ['its bare path', SHARED],
      ['the previous build', `${SHARED}?dpl=${OLD_BUILD}`],
    ])('does not fetch an unchanged file again that is stored under %s', async (_, storedAs) => {
      await storeFile(storedAs);

      await cachePageAndScrape('/app/dashboard');

      expect(fetchedStaticFiles()).toEqual([`${NEW_ONLY}?dpl=${NEW_BUILD}`]);
      expect(offlineAssets()).toEqual([storedAs, NEW_ONLY]);
    });

    it('takes a file from the precache, and keeps it once the next worker empties that', async () => {
      await storeFile(NEW_ONLY, PRECACHE);
      await storeFile(SHARED, PRECACHE);

      await cachePageAndScrape('/app/dashboard');

      expect(fetchedStaticFiles()).toEqual([]);
      expect(offlineAssets().toSorted()).toEqual([SHARED, NEW_ONLY].toSorted());
    });

    it('does not store the login page of a captive portal as a file', async () => {
      staticFile = (): Response =>
        new Response('<html>Login</html>', { headers: { 'content-type': 'text/html' } });

      await cachePageAndScrape('/app/dashboard');

      expect(offlineAssets()).toEqual([]);
    });

    it('does not count such a login page in another cache as the file', async () => {
      staticFile = (): Response =>
        new Response('<html>Login</html>', { headers: { 'content-type': 'text/html' } });
      await store(CACHE_NAMES.JS, SHARED, '<html>Login</html>', 'text/html');
      await storeFile(NEW_ONLY);

      await expect(cachePageAndScrape('/app/dashboard')).resolves.toBe(false);
    });

    it('replaces such a page that is stored already', async () => {
      const storedAs = `${SHARED}?dpl=${OLD_BUILD}`;
      await store(CACHE_NAMES.OFFLINE_ASSETS, storedAs, '<html>Login</html>', 'text/html');

      await cachePageAndScrape('/app/dashboard');

      expect(offlineAssets().toSorted()).toEqual([SHARED, NEW_ONLY].toSorted());
    });
  });

  describe('pruning', () => {
    /** What a phone holds after an update from a build that stored every file twice. */
    beforeEach(async () => {
      for (const chunk of [SHARED, OLD_ONLY]) {
        await storeFile(`${chunk}?dpl=${OLD_BUILD}`);
        await storeFile(chunk);
      }
      await storeFile(NEW_ONLY);
      await storeFile(MAP_STYLE);
      await storePage('/app/dashboard', NEW_BUILD, [SHARED, NEW_ONLY]);
    });

    it('leaves one copy of each file the cached pages name, and other assets alone', async () => {
      await open(NEW_BUILD);

      await pruneUnusedStaticFiles();

      expect(paths().toSorted()).toEqual([SHARED, NEW_ONLY, MAP_STYLE].toSorted());
    });

    it('keeps the files of a cached page the update has not downloaded again', async () => {
      await storePage('/app/profile', OLD_BUILD, [SHARED, OLD_ONLY]);
      await open(NEW_BUILD);

      await pruneUnusedStaticFiles();

      expect(paths().toSorted()).toEqual([SHARED, OLD_ONLY, NEW_ONLY, MAP_STYLE].toSorted());
    });

    it('keeps the files only an RSC payload names', async () => {
      const payload = `1:I["${OLD_ONLY.replace('/_next/', '')}"]`;
      await store(CACHE_NAMES.RSC, '/app/map?_rsc', payload, 'text/x-component');
      await open(NEW_BUILD);

      await pruneUnusedStaticFiles();

      expect(paths()).toContain(OLD_ONLY);
    });

    it.each([
      ['of the previous build', OLD_BUILD],
      ['that does not say its build', undefined],
    ])('waits while a page %s is open, and runs once it is gone', async (_, build) => {
      const before = offlineAssets();
      await open(build);
      await open(NEW_BUILD);

      await pruneUnusedStaticFiles();
      expect(offlineAssets()).toEqual(before);

      openPages.shift();
      await pruneUnusedStaticFiles();
      expect(paths()).not.toContain(OLD_ONLY);
    });

    it('waits while a page is downloading', async () => {
      const before = offlineAssets();
      await open(NEW_BUILD);
      const download = cachePageAndScrape('/app/map');

      await pruneUnusedStaticFiles();
      expect(offlineAssets()).toEqual(before);

      await download;
      await pruneUnusedStaticFiles();
      expect(paths()).not.toContain(OLD_ONLY);
    });

    it('deletes nothing when a page that needs a file is downloaded meanwhile', async () => {
      renderedChunks = [OLD_ONLY];
      await open(NEW_BUILD);

      // runs after the pruning has read the cached pages and before it deletes what they do not name
      let started = false;
      const openCache = caches.open.bind(caches);
      caches.open = async (name: string): Promise<Cache> => {
        if (name === CACHE_NAMES.OFFLINE_ASSETS && !started) {
          started = true;
          await cachePageAndScrape('/app/map');
        }
        return openCache(name);
      };

      await pruneUnusedStaticFiles();

      expect(started).toBe(true);
      expect(paths()).toContain(OLD_ONLY);
    });

    it('reads the cached pages once per build, not at every start of the app', async () => {
      await open(NEW_BUILD);
      await pruneUnusedStaticFiles();
      await storeFile(OLD_ONLY);

      await pruneUnusedStaticFiles();

      expect(paths()).toContain(OLD_ONLY);
    });
  });
});
