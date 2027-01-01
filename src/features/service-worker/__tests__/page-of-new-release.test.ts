import { CACHE_NAMES } from '@/features/service-worker/constants';
import type { Serwist } from 'serwist';

jest.mock('@/features/service-worker/offline-support/map-viewer', () => ({
  normalizeTileUrl: jest.fn(),
}));

const ORIGIN = 'https://conveniat27.ch';
const DASHBOARD = '/app/dashboard';
const PRECACHE = 'serwist-precache-v2';
const script = (release: string): string => `/_next/static/chunks/${release}.js`;

const dashboardOf = (release: string): Response =>
  new Response(
    `<!DOCTYPE html><html lang="de"><body>${release}<script src="${script(release)}?dpl=${release}"></script></body></html>`,
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  );
const file = (): Response =>
  new Response('code', { headers: { 'Content-Type': 'application/javascript' } });

/** The address without its query: the caches are asked with `ignoreSearch`. */
const pathOf = (key: RequestInfo | URL): string =>
  new URL(key instanceof Request ? key.url : key, ORIGIN).pathname;

const stores = new Map<string, Map<string, Response>>();
const openCache = (name: string): Cache => {
  const entries = stores.get(name) ?? new Map<string, Response>();
  stores.set(name, entries);
  return {
    match: (key: RequestInfo) => Promise.resolve(entries.get(pathOf(key))?.clone()),
    put: (key: RequestInfo, response: Response) => {
      entries.set(pathOf(key), response);
      return Promise.resolve();
    },
    delete: (key: RequestInfo) => Promise.resolve(entries.delete(pathOf(key))),
  } as unknown as Cache;
};
const savedDashboard = async (): Promise<string | undefined> => {
  const saved = await openCache(CACHE_NAMES.PAGES).match(DASHBOARD);
  return saved?.text();
};

describe('the dashboard of a new release, opened in the app', () => {
  const NodeRequest = globalThis.Request;
  let handler: typeof import('@/features/service-worker/offline-support/fetch-handler');
  /** Answers the request for the script of the new release. */
  let answerScript: (response: Response) => void;

  beforeEach(async () => {
    stores.clear();
    const scriptAnswer = new Promise<Response>((resolve) => {
      answerScript = resolve;
    });
    Object.assign(globalThis, {
      self: globalThis,
      location: new URL(`${ORIGIN}/sw.js`),
      // a worker resolves a relative address against its own; Node throws instead
      Request: class extends NodeRequest {
        constructor(input: RequestInfo | URL, init?: RequestInit) {
          super(typeof input === 'string' ? new URL(input, ORIGIN) : input, init);
        }
      },
      registration: { installing: {}, waiting: null },
      clients: { matchAll: () => Promise.resolve([]), get: () => Promise.resolve() },
      caches: {
        open: (name: string) => Promise.resolve(openCache(name)),
        delete: (name: string) => Promise.resolve(stores.delete(name)),
        match: async (key: RequestInfo) => {
          for (const name of stores.keys()) {
            const match = await openCache(name).match(key);
            if (match) return match;
          }
          return;
        },
      },
      fetch: (input: RequestInfo | URL) =>
        pathOf(input) === DASHBOARD ? Promise.resolve(dashboardOf('new')) : scriptAnswer,
    });
    Object.defineProperty(globalThis, 'navigator', {
      value: { onLine: true },
      configurable: true,
    });
    for (const method of ['log', 'warn'] as const) {
      jest.spyOn(console, method).mockImplementation(() => {});
    }

    jest.resetModules();
    handler = await import('@/features/service-worker/offline-support/fetch-handler');
    // what the phone holds of the previous release, its script in the precache alone
    await openCache(CACHE_NAMES.PAGES).put(DASHBOARD, dashboardOf('old'));
    await openCache(PRECACHE).put(script('old'), file());
  });

  afterEach(() => jest.restoreAllMocks());

  /** Opens the dashboard; the worker goes on with `done` after the page is shown. */
  const open = async (): Promise<{ done: Promise<unknown> }> => {
    const request = new Request(DASHBOARD, { headers: { 'user-agent': 'Conveniat27App/1.0' } });
    Object.defineProperty(request, 'destination', { value: 'document' });
    Object.defineProperty(request, 'mode', { value: 'navigate' });
    let answer: Promise<Response> | undefined;
    const work: Promise<unknown>[] = [];
    handler.handleFetchEvent({} as Serwist)({
      request,
      clientId: '',
      resultingClientId: 'phone',
      respondWith: (response: Promise<Response>) => {
        answer = response;
      },
      waitUntil: (promise: Promise<unknown>) => {
        work.push(promise);
      },
    } as unknown as FetchEvent);
    const shown = await answer;
    await expect(shown?.text()).resolves.toContain('new');
    // the worker saves what it can without the script
    await new Promise((resolve) => setTimeout(resolve, 20));
    return { done: Promise.all(work) };
  };

  it('replaces the saved one only once its script is on the phone', async () => {
    const { done } = await open();
    await expect(savedDashboard()).resolves.toContain('old');

    answerScript(file());
    await done;
    await expect(savedDashboard()).resolves.toContain('new');
  });

  it('leaves the saved one when its script cannot be had', async () => {
    const { done } = await open();
    answerScript(new Response('', { status: 404 }));
    await done;
    await expect(savedDashboard()).resolves.toContain('old');
  });

  it('is saved without its script when there is no copy to fall back to', async () => {
    await openCache(CACHE_NAMES.PAGES).delete(DASHBOARD);
    const { done } = await open();
    answerScript(new Response('', { status: 404 }));
    await done;
    await expect(savedDashboard()).resolves.toContain('new');
  });

  it('keeps a script it took from the precache, which the next release empties', async () => {
    await openCache(PRECACHE).put(script('new'), file());
    const { done } = await open();
    await done;
    stores.delete(PRECACHE);
    await expect(caches.match(script('new'))).resolves.toBeDefined();
  });

  it('is not saved for the next user when somebody logs in meanwhile', async () => {
    const { done } = await open();
    await handler.forgetCachedSession();
    answerScript(file());
    await done;
    await expect(savedDashboard()).resolves.toContain('old');
  });
});
