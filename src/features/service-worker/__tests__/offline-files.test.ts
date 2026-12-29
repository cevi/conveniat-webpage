import { asOfflineFile } from '@/utils/offline-file';
import type { Serwist } from 'serwist';

// The map module reads the worker's `self.location` on load; no request below is a map tile.
jest.mock('@/features/service-worker/offline-support/map-viewer', () => ({
  normalizeTileUrl: jest.fn(),
}));
// Serwist keeps the age of its entries in IndexedDB, which Jest does not have
jest.mock('serwist', () => ({
  ...jest.requireActual<typeof import('serwist')>('serwist'),
  ExpirationPlugin: jest.fn(),
}));

const ORIGIN = 'https://conveniat27.ch';
const PLAN = `${ORIGIN}/api/documents/file/plan.pdf`;

const cacheStore = new Map<string, Map<string, Response>>();
const urlOf = (key: RequestInfo): string =>
  new URL(key instanceof Request ? key.url : key, ORIGIN).href;
const openCache = (name: string): Cache => {
  const entries = cacheStore.get(name) ?? new Map<string, Response>();
  cacheStore.set(name, entries);
  return {
    match: (key: RequestInfo) => Promise.resolve(entries.get(urlOf(key))?.clone()),
    put: (key: RequestInfo, response: Response) => {
      entries.set(urlOf(key), response);
      return Promise.resolve();
    },
    keys: () => Promise.resolve([...entries.keys()].map((url) => new Request(url))),
  } as unknown as Cache;
};

/** Serwist tells an event from its other options with `instanceof`. */
class FakeFetchEvent {
  readonly clientId = '';
  readonly resultingClientId = '';
  readonly pending: Promise<unknown>[] = [];
  answer: Promise<Response> | undefined;

  constructor(readonly request: Request) {}

  respondWith(answer: Promise<Response>): void {
    this.answer = answer;
  }

  waitUntil(promise: Promise<unknown>): void {
    this.pending.push(promise);
  }
}

let handleFetchEvent: typeof import('@/features/service-worker/offline-support/fetch-handler').handleFetchEvent;

const fetchMock = jest.fn();
const originalFetch = globalThis.fetch;
const originalCaches = globalThis.caches;

/** What the worker answers for a file, once everything it does on the side is done. */
const load = async (url: string): Promise<Response> => {
  const event = new FakeFetchEvent(new Request(url));
  handleFetchEvent({} as Serwist)(event as unknown as FetchEvent);
  if (event.answer === undefined) throw new Error(`The worker left ${url} to the browser`);
  const response = await event.answer;
  await Promise.all(event.pending);
  return response;
};

const pdf = (body: string): Response =>
  new Response(body, { headers: { 'content-type': 'application/pdf' } });

describe('files of the emergency cards', () => {
  beforeAll(async () => {
    // Serwist decides on load whether it runs in a worker
    Object.assign(globalThis, {
      self: globalThis,
      location: new URL(ORIGIN),
      __WB_DISABLE_DEV_LOGS: true,
      FetchEvent: FakeFetchEvent,
      ExtendableEvent: FakeFetchEvent,
    });
    ({ handleFetchEvent } =
      await import('@/features/service-worker/offline-support/fetch-handler'));
  });

  beforeEach(() => {
    cacheStore.clear();
    fetchMock.mockReset();
    globalThis.fetch = fetchMock;
    globalThis.caches = {
      open: (name: string) => Promise.resolve(openCache(name)),
      match: (key: RequestInfo, { cacheName = '' }: MultiCacheQueryOptions = {}) =>
        openCache(cacheName).match(key),
    } as unknown as CacheStorage;
    for (const method of ['log', 'warn', 'error'] as const) {
      jest.spyOn(console, method).mockImplementation(() => {});
    }
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    globalThis.caches = originalCaches;
    jest.restoreAllMocks();
  });

  it('opens a downloaded PDF without a connection, in every language of the app', async () => {
    fetchMock.mockResolvedValueOnce(pdf('plan'));
    await load(asOfflineFile(PLAN));

    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const answer = await load(asOfflineFile(`${PLAN}?locale=fr`));

    expect(answer.headers.get('content-type')).toBe('application/pdf');
    await expect(answer.text()).resolves.toBe('plan');
  });

  it('shows the replaced file as long as there is a connection', async () => {
    fetchMock.mockResolvedValueOnce(pdf('old')).mockResolvedValueOnce(pdf('new'));
    await load(asOfflineFile(PLAN));

    const answer = await load(asOfflineFile(PLAN));
    await expect(answer.text()).resolves.toBe('new');
  });

  it('does not keep the login page of a wifi in place of the file', async () => {
    fetchMock.mockResolvedValueOnce(pdf('plan'));
    await load(asOfflineFile(PLAN));
    fetchMock.mockResolvedValueOnce(
      new Response('<html>', { headers: { 'content-type': 'text/html' } }),
    );
    await load(asOfflineFile(PLAN));

    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const answer = await load(asOfflineFile(PLAN));
    await expect(answer.text()).resolves.toBe('plan');
  });
});
