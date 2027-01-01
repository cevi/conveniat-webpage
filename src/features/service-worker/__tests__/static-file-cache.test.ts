import { CACHE_NAMES } from '@/features/service-worker/constants';
import { cachePageAndScrape } from '@/features/service-worker/offline-support/prefetch';

const NEW_BUILD = '1_65_0-bbbbbbbb';
jest.mock('@/config/deployment-id', () => ({ deploymentId: '1_65_0-bbbbbbbb' }));
const OLD_BUILD = '1_64_0-aaaaaaaa';

const ORIGIN = 'https://conveniat27.ch';
const SHARED = '/_next/static/chunks/0lrci0jh8m-rr.js';
const NEW_ONLY = '/_next/static/chunks/35l25y1h5uzn_.js';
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
  `<html data-dpl-id="${build}">` +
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

const storeFile = (url: string, name: string = CACHE_NAMES.JS): Promise<void> =>
  store(name, url, 'chunk', 'application/javascript');

describe('static files of the offline download across releases', () => {
  const OriginalRequest = globalThis.Request;
  const originalCaches = globalThis.caches;
  const originalFetch = globalThis.fetch;
  const originalNavigator = globalThis.navigator;
  let entries: Map<string, Entry[]>;
  /** What the server answers for a static file. */
  let staticFile: () => Response;

  beforeEach(() => {
    const memory = inMemoryCaches();
    globalThis.caches = memory.storage;
    entries = memory.entries;
    staticFile = (): Response =>
      new Response('chunk', { headers: { 'content-type': 'application/javascript' } });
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
        new Response(pageOf(NEW_BUILD, [SHARED, NEW_ONLY]), {
          headers: { 'content-type': isRsc ? 'text/x-component' : 'text/html' },
        }),
      );
    }) as typeof fetch;
    const define = (name: string, value: unknown): void => {
      Object.defineProperty(globalThis, name, { value, configurable: true });
    };
    define('location', new URL(ORIGIN));
    define('navigator', { onLine: true });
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
    jest.restoreAllMocks();
  });

  const savedFiles = (): string[] =>
    (entries.get(CACHE_NAMES.JS) ?? []).map(({ url }) => url.slice(ORIGIN.length));
  const fetchedStaticFiles = (): string[] =>
    (globalThis.fetch as jest.Mock).mock.calls
      .map(([url]) => String(url))
      .filter((url) => url.startsWith('/_next/static/'));

  describe('downloading a page', () => {
    it('fetches a file once and stores it without the build it was asked for with', async () => {
      await cachePageAndScrape('/app/dashboard');

      expect(fetchedStaticFiles().toSorted()).toEqual(
        [`${SHARED}?dpl=${NEW_BUILD}`, `${NEW_ONLY}?dpl=${NEW_BUILD}`].toSorted(),
      );
      expect(savedFiles().toSorted()).toEqual([SHARED, NEW_ONLY].toSorted());
    });

    it.each([
      ['its bare path', SHARED],
      ['the previous build', `${SHARED}?dpl=${OLD_BUILD}`],
    ])('does not fetch an unchanged file again that is stored under %s', async (_, storedAs) => {
      await storeFile(storedAs);

      await cachePageAndScrape('/app/dashboard');

      expect(fetchedStaticFiles()).toEqual([`${NEW_ONLY}?dpl=${NEW_BUILD}`]);
      expect(savedFiles()).toEqual([storedAs, NEW_ONLY]);
    });

    it('leaves a file to the precache that is there', async () => {
      await storeFile(NEW_ONLY, PRECACHE);
      await storeFile(SHARED, PRECACHE);

      await cachePageAndScrape('/app/dashboard');

      expect(fetchedStaticFiles()).toEqual([]);
      expect(savedFiles()).toEqual([]);
    });

    it('does not store the login page of a captive portal as a file', async () => {
      staticFile = (): Response =>
        new Response('<html>Login</html>', { headers: { 'content-type': 'text/html' } });

      await cachePageAndScrape('/app/dashboard');

      expect(savedFiles()).toEqual([]);
    });

    it('does not count such a login page in another cache as the file', async () => {
      staticFile = (): Response =>
        new Response('<html>Login</html>', { headers: { 'content-type': 'text/html' } });
      await store(CACHE_NAMES.CSS, SHARED, '<html>Login</html>', 'text/html');
      await storeFile(NEW_ONLY);

      await expect(cachePageAndScrape('/app/dashboard')).resolves.toBe(false);
    });

    it('replaces such a page that is stored already', async () => {
      const storedAs = `${SHARED}?dpl=${OLD_BUILD}`;
      await store(CACHE_NAMES.JS, storedAs, '<html>Login</html>', 'text/html');

      await cachePageAndScrape('/app/dashboard');

      expect(savedFiles().toSorted()).toEqual([SHARED, NEW_ONLY].toSorted());
    });
  });
});
