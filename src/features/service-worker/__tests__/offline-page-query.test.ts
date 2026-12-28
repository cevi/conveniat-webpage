import { CACHE_NAMES } from '@/features/service-worker/constants';
import { handleFetchEvent } from '@/features/service-worker/offline-support/fetch-handler';
import type { Serwist } from 'serwist';

jest.mock('@/features/service-worker/offline-support/map-viewer', () => ({
  normalizeTileUrl: jest.fn(),
}));

const ORIGIN = 'https://conveniat27.ch';

/** The page cache as a browser answers from it: the oldest entry that matches wins. */
const pagesCacheOf = (saved: string[]): Cache =>
  ({
    match: (key: RequestInfo | URL, options?: CacheQueryOptions): Promise<Response | undefined> => {
      const wanted = new URL(key instanceof Request ? key.url : key, ORIGIN);
      const hit = saved.find((path) => {
        const url = new URL(path, ORIGIN);
        return (
          url.pathname === wanted.pathname &&
          (options?.ignoreSearch === true || url.search === wanted.search)
        );
      });
      return Promise.resolve(hit === undefined ? undefined : new Response(hit));
    },
    keys: () => Promise.resolve(saved.map((path) => new Request(`${ORIGIN}${path}`))),
  }) as unknown as Cache;

const openOffline = async (path: string, saved: string[]): Promise<string> => {
  const pagesCache = pagesCacheOf(saved);
  const emptyCache = pagesCacheOf([]);
  globalThis.caches = {
    open: (name: string) => Promise.resolve(name === CACHE_NAMES.PAGES ? pagesCache : emptyCache),
    match: () => Promise.resolve(),
  } as unknown as CacheStorage;

  let answer: Promise<Response> | undefined;
  handleFetchEvent({} as Serwist)({
    request: {
      url: `${ORIGIN}${path}`,
      method: 'GET',
      mode: 'navigate',
      destination: 'document',
      headers: new Headers(),
    },
    clientId: '',
    resultingClientId: 'client-1',
    respondWith: (response: Promise<Response>): void => {
      answer = response;
    },
    waitUntil: jest.fn(),
  } as unknown as FetchEvent);
  if (answer === undefined) throw new Error('the worker did not answer the page request');
  const response = await answer;
  return response.text();
};

describe('offline page request for an address saved with several queries', () => {
  const originalCaches = globalThis.caches;
  const originalNavigator = globalThis.navigator;

  beforeEach(() => {
    Object.defineProperty(globalThis, 'navigator', {
      value: { onLine: false },
      configurable: true,
    });
  });

  afterEach(() => {
    globalThis.caches = originalCaches;
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      configurable: true,
    });
  });

  it('opens the list from its own page, not from the page of a block saved earlier', async () => {
    const saved = ['/app/schedule?id=a', '/app/schedule'];

    await expect(openOffline('/app/schedule', saved)).resolves.toBe('/app/schedule');
  });

  it('opens a block from its own page, not from the one of the list', async () => {
    const saved = ['/app/schedule', '/app/schedule?id=a'];

    await expect(openOffline('/app/schedule?id=a', saved)).resolves.toBe('/app/schedule?id=a');
  });

  it('still opens a block that was never saved from the page of the list', async () => {
    await expect(openOffline('/app/schedule?id=a', ['/app/schedule'])).resolves.toBe(
      '/app/schedule',
    );
  });
});
