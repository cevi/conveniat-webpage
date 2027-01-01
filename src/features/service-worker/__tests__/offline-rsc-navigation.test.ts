import { addAppModeClient } from '@/features/service-worker/app-mode';
import { CACHE_NAMES } from '@/features/service-worker/constants';
import { handleFetchEvent } from '@/features/service-worker/offline-support/fetch-handler';
import type { Serwist } from 'serwist';

// The map module reads the worker's `self.location` on load; no request below is a map tile.
jest.mock('@/features/service-worker/offline-support/map-viewer', () => ({
  normalizeTileUrl: jest.fn(),
}));

const ORIGIN = 'https://conveniat27.ch';
const APP_CLIENT = 'installed-app-window';

const cacheKey = (request: RequestInfo | URL): string =>
  request instanceof Request ? request.url : new URL(request, ORIGIN).href;

/** CacheStorage keeps entries in insertion order, which the pathname fallback depends on. */
class MemoryCache {
  private readonly entries = new Map<string, Response>();

  match(request: RequestInfo | URL): Promise<Response | undefined> {
    const key = cacheKey(request);
    return Promise.resolve(this.entries.get(key)?.clone());
  }

  put(request: RequestInfo | URL, response: Response): Promise<void> {
    const key = cacheKey(request);
    this.entries.set(key, response.clone());
    return Promise.resolve();
  }

  keys(): Promise<Request[]> {
    return Promise.resolve([...this.entries.keys()].map((url) => new Request(url)));
  }
}

const cacheStorage = new Map<string, MemoryCache>();

const fetchRsc = async (
  path: string,
  headers: Record<string, string>,
  sentFrom = '/app/dashboard',
): Promise<Response> => {
  const event = {
    request: new Request(`${ORIGIN}${path}`, {
      headers: { RSC: '1', ...headers },
      referrer: `${ORIGIN}${sentFrom}`,
    }),
    clientId: APP_CLIENT,
    resultingClientId: '',
    respondWith: jest.fn(),
    waitUntil: jest.fn(),
  };
  handleFetchEvent({} as Serwist)(event as unknown as FetchEvent);
  const [answer] = event.respondWith.mock.calls[0] as [Promise<Response>];
  const response = await answer;
  // The worker writes the cache without holding up the response.
  await new Promise((resolve) => setTimeout(resolve, 0));
  return response;
};

const setOnline = (onLine: boolean): void => {
  Object.defineProperty(globalThis.navigator, 'onLine', { value: onLine, configurable: true });
};

/** Stores the chat payload the way the worker does online, as answered by `build`. */
const storeChatPayloadOf = async (build: string): Promise<void> => {
  globalThis.fetch = jest.fn(() =>
    Promise.resolve(
      new Response(`chat of ${build}`, {
        headers: { 'Content-Type': 'text/x-component', 'x-nextjs-deployment-id': build },
      }),
    ),
  );
  setOnline(true);
  await fetchRsc('/app/chat?_rsc=tap', { 'x-deployment-id': build });
};

describe('offline RSC answers for navigations', () => {
  const originalFetch = globalThis.fetch;

  beforeAll(() => {
    Object.assign(globalThis, {
      self: { location: { origin: ORIGIN } },
      caches: {
        open: (name: string): Promise<MemoryCache> => {
          const cache = cacheStorage.get(name) ?? new MemoryCache();
          cacheStorage.set(name, cache);
          return Promise.resolve(cache);
        },
      },
    });
    addAppModeClient(APP_CLIENT);
  });

  beforeEach(() => {
    cacheStorage.clear();
    globalThis.fetch = jest.fn((input: RequestInfo | URL) => {
      const { headers } = new Request(input);
      const kind = headers.has('Next-Router-Prefetch') ? 'route tree' : 'navigation';
      return Promise.resolve(
        new Response(`${kind} payload`, { headers: { 'Content-Type': 'text/x-component' } }),
      );
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  afterAll(() => {
    setOnline(true);
  });

  test('answers an offline navigation from the page it was stored from, never with a prefetched route tree', async () => {
    setOnline(true);
    // The map prefetches the chat link, then the user opens the chats.
    await fetchRsc('/app/chat?_rsc=tree', {
      'Next-Router-Prefetch': '1',
      'Next-Router-Segment-Prefetch': '/_tree',
    });
    await fetchRsc('/app/chat?_rsc=from-map', { 'Next-Router-State-Tree': 'map' });

    setOnline(false);
    // with a parameter, so it is not the very same URL
    const response = await fetchRsc('/app/chat?filter=all&_rsc=from-map', {
      'Next-Router-State-Tree': 'map',
    });

    expect(await response.text()).toBe('navigation payload');
  });

  test('has the router load the document when the stored payload is for another router state', async () => {
    setOnline(true);
    await fetchRsc('/app/chat?_rsc=from-map', { 'Next-Router-State-Tree': 'map' });

    setOnline(false);
    // The payload lacks what the router already had on the map, so the page would never open.
    const response = await fetchRsc('/app/chat?_rsc=from-dashboard', {
      'Next-Router-State-Tree': 'dashboard',
    });

    expect(response.status).toBe(503);
  });

  test('answers a navigation from any router state with the page the download stored', async () => {
    const rsc = await caches.open(CACHE_NAMES.RSC);
    await rsc.put(`${ORIGIN}/app/chat?_rsc`, new Response('whole page'));

    setOnline(false);
    const response = await fetchRsc('/app/chat?_rsc=from-dashboard', {
      'Next-Router-State-Tree': 'dashboard',
    });

    expect(await response.text()).toBe('whole page');
  });

  test('answers an offline prefetch with an empty 503 and still serves the tap that follows', async () => {
    await storeChatPayloadOf('1_46_2-0ca1769e');

    setOnline(false);
    // The dashboard shows a link to the chats: the router asks for the route tree.
    const prefetch = await fetchRsc('/app/chat?_rsc=tree', {
      'Next-Router-Prefetch': '1',
      'Next-Router-Segment-Prefetch': '/_tree',
      'x-deployment-id': '1_46_2-0ca1769e',
    });

    expect(prefetch.status).toBe(503);
    expect(await prefetch.text()).toBe('');

    const navigation = await fetchRsc('/app/chat?_rsc=tap', {
      'x-deployment-id': '1_46_2-0ca1769e',
    });

    expect(await navigation.text()).toBe('chat of 1_46_2-0ca1769e');
  });

  describe('a payload of another build', () => {
    /**
     * Reading a payload runs the chunks it names before the router compares builds, so a payload
     * the previous build stored put that build's code into the page of the new one.
     */
    test('is not served to the page of the new build, which then loads the page as a document', async () => {
      await storeChatPayloadOf('1_46_1-6b1e0a2c');

      setOnline(false);
      const response = await fetchRsc('/app/chat?_rsc=tap', {
        'x-deployment-id': '1_46_2-0ca1769e',
      });

      expect(response.status).toBe(503);
    });

    test('is still served to a page of the build that stored it', async () => {
      await storeChatPayloadOf('1_46_2-0ca1769e');

      setOnline(false);
      const response = await fetchRsc('/app/chat?_rsc=tap', {
        'x-deployment-id': '1_46_2-0ca1769e',
      });

      expect(await response.text()).toBe('chat of 1_46_2-0ca1769e');
    });
  });
});
