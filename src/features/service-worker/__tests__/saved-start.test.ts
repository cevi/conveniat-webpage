import { deploymentId } from '@/config/deployment-id';
import { CACHE_NAMES } from '@/features/service-worker/constants';
import type { Serwist } from 'serwist';

jest.mock('@/features/service-worker/offline-support/map-viewer', () => ({
  normalizeTileUrl: jest.fn(),
}));

const ORIGIN = 'https://conveniat27.ch';
const DASHBOARD = `${ORIGIN}/app/dashboard`;
const ENTRYPOINT = `${ORIGIN}/entrypoint`;

const page = (text: string, { build = deploymentId, lang = 'de', app = true } = {}): Response =>
  new Response(
    `<!DOCTYPE html><html class="font" lang="${lang}"${app ? ' data-app=""' : ''} data-dpl-id="${build}"><body>${text}</body></html>`,
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  );

const session = (name: string): Response =>
  new Response(JSON.stringify({ user: { name }, expires: '2027-08-01T00:00:00.000Z' }));

const keyOf = (key: RequestInfo | URL): string => {
  const url = new URL(typeof key === 'string' || key instanceof URL ? key : key.url, ORIGIN);
  return `${url.origin}${url.pathname}`;
};

/** Loaded anew for every test: the worker keeps its state in memory. */
let handleFetchEvent: typeof import('@/features/service-worker/offline-support/fetch-handler').handleFetchEvent;
let stores: Map<string, Map<string, Response>>;
let localeCookie: string | undefined;

const storeOf = (name: string): Map<string, Response> => {
  const store = stores.get(name) ?? new Map<string, Response>();
  stores.set(name, store);
  return store;
};

const save = (name: string, url: string, response: Response): void => {
  storeOf(name).set(keyOf(url), response);
};

const loadWorker = async (): Promise<void> => {
  jest.resetModules();
  ({ handleFetchEvent } = await import('@/features/service-worker/offline-support/fetch-handler'));
};

const send = (
  request: Request,
  { clientId = '', resultingClientId = '' } = {},
): { answer: Promise<Response>; lifetime: Promise<unknown>[] } => {
  let answer: Promise<Response> | undefined;
  const lifetime: Promise<unknown>[] = [];
  handleFetchEvent({} as Serwist)({
    request,
    clientId,
    resultingClientId,
    respondWith: (response: Promise<Response>) => {
      answer = response;
    },
    waitUntil: (promise: Promise<unknown>) => {
      lifetime.push(promise);
    },
  } as unknown as FetchEvent);
  if (answer === undefined) throw new Error('the worker did not answer');
  return { answer, lifetime };
};

/** The native app loading a page, as its WebView does. */
const load = (url: string, init: RequestInit = {}): Request => {
  const request = new Request(url, {
    headers: { 'user-agent': 'Mozilla/5.0 conveniat27-app' },
    ...init,
  });
  Object.defineProperty(request, 'destination', { value: 'document' });
  Object.defineProperty(request, 'mode', { value: 'navigate' });
  return request;
};

const start = (url = `${DASHBOARD}?app-mode=true`, init: RequestInit = {}): Promise<Response> =>
  send(load(url, init), { resultingClientId: 'phone' }).answer;

const askForSession = (init: RequestInit = {}, clientId = 'phone'): Promise<Response> =>
  send(new Request(`${ORIGIN}/api/auth/session`, init), { clientId }).answer;

/** What the worker has answered by now, without letting any time pass for the network. */
const answeredAtOnce = async (answer: Promise<Response>): Promise<string | undefined> => {
  let text: string | undefined;
  void answer.then(async (response) => {
    text = await response.text();
  });
  await jest.advanceTimersByTimeAsync(0);
  await jest.advanceTimersByTimeAsync(0);
  return text;
};

describe('an app start with a saved dashboard', () => {
  const originalFetch = globalThis.fetch;
  const originalCaches = globalThis.caches;
  const originalNavigator = globalThis.navigator;

  beforeEach(async () => {
    await loadWorker();
    jest.useFakeTimers();
    stores = new Map();
    localeCookie = 'de';
    // a network that never answers, unless a test says otherwise
    globalThis.fetch = jest.fn(() => new Promise<Response>(() => {}));
    globalThis.caches = {
      open: (name: string) =>
        Promise.resolve({
          match: (key: RequestInfo | URL) =>
            Promise.resolve(storeOf(name).get(keyOf(key))?.clone()),
          keys: () => Promise.resolve([...storeOf(name).keys()].map((url) => new Request(url))),
          put: (key: RequestInfo | URL, response: Response) => {
            storeOf(name).set(keyOf(key), response);
            return Promise.resolve();
          },
          delete: (key: RequestInfo | URL) => Promise.resolve(storeOf(name).delete(keyOf(key))),
        }),
      match: () => Promise.resolve(),
      delete: (name: string) => Promise.resolve(stores.delete(name)),
    } as unknown as CacheStorage;
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
    Object.defineProperty(globalThis, 'self', {
      value: {
        location: { origin: ORIGIN },
        registration: { installing: null, waiting: null },
        cookieStore: {
          get: () => Promise.resolve(localeCookie === undefined ? null : { value: localeCookie }),
        },
        clients: {
          get: () => Promise.resolve(),
          matchAll: () =>
            Promise.resolve([{ id: 'iphone', url: DASHBOARD, postMessage: jest.fn() }]),
        },
      },
      configurable: true,
    });
  });

  afterEach(() => {
    jest.useRealTimers();
    globalThis.fetch = originalFetch;
    globalThis.caches = originalCaches;
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      configurable: true,
    });
    Reflect.deleteProperty(globalThis, 'self');
  });

  it('shows the entrypoint and the dashboard without waiting for the network', async () => {
    save(CACHE_NAMES.PAGES, ENTRYPOINT, page('saved entrypoint', { app: false, lang: 'en' }));
    save(CACHE_NAMES.PAGES, DASHBOARD, page('saved dashboard'));

    await expect(answeredAtOnce(start(`${ENTRYPOINT}?app-mode=true`))).resolves.toContain(
      'saved entrypoint',
    );
    await expect(answeredAtOnce(start())).resolves.toContain('saved dashboard');
  });

  it('does so in WebKit, which names no page for a navigation', async () => {
    save(CACHE_NAMES.PAGES, DASHBOARD, page('saved dashboard'));
    const { answer } = send(load(DASHBOARD, { headers: {} }));
    await expect(answeredAtOnce(answer)).resolves.toContain('saved dashboard');
  });

  it('saves the page of the server for the next start', async () => {
    save(CACHE_NAMES.PAGES, DASHBOARD, page('saved dashboard'));
    globalThis.fetch = jest.fn(
      () =>
        new Promise<Response>((resolve) => {
          setTimeout(() => resolve(page('fresh dashboard')), 1000);
        }),
    );
    await expect(answeredAtOnce(start())).resolves.toContain('saved dashboard');
    await jest.advanceTimersByTimeAsync(1000);
    await expect(answeredAtOnce(start())).resolves.toContain('fresh dashboard');
  });

  it.each([
    ['of another build', page('saved', { build: '1_0_0-abc' })],
    ['in another language', page('saved', { lang: 'fr' })],
    ['in the design of the website', page('saved', { app: false })],
  ])('waits for the network when the saved dashboard is %s', async (_reason, saved) => {
    save(CACHE_NAMES.PAGES, DASHBOARD, saved);
    await expect(answeredAtOnce(start())).resolves.toBeUndefined();
  });

  it('waits when the worker cannot tell the language of the reader', async () => {
    save(CACHE_NAMES.PAGES, DASHBOARD, page('saved dashboard'));
    localeCookie = undefined;
    await expect(answeredAtOnce(start())).resolves.toBeUndefined();
  });

  it('waits on a reload, which asks for the page of the server', async () => {
    save(CACHE_NAMES.PAGES, DASHBOARD, page('saved dashboard'));
    await expect(answeredAtOnce(start(undefined, { cache: 'no-cache' }))).resolves.toBeUndefined();
  });

  it('waits after a login, until the dashboard is saved for the new user', async () => {
    save(CACHE_NAMES.PAGES, DASHBOARD, page('dashboard of a guest'));
    send(new Request(`${ORIGIN}/api/auth/signin/cevi-db`, { method: 'POST' })).answer.catch(
      () => {},
    );
    await jest.advanceTimersByTimeAsync(0);
    // the browser stops the worker while the user logs in at Cevi.DB
    await loadWorker();

    await expect(answeredAtOnce(start())).resolves.toBeUndefined();
    globalThis.fetch = jest.fn(() => Promise.resolve(page('dashboard of Lena')));
    await expect(answeredAtOnce(start())).resolves.toContain('dashboard of Lena');
    globalThis.fetch = jest.fn(() => new Promise<Response>(() => {}));
    await expect(answeredAtOnce(start())).resolves.toContain('dashboard of Lena');
  });

  describe('the session', () => {
    beforeEach(() => {
      save(CACHE_NAMES.PAGES, DASHBOARD, page('saved dashboard'));
      save(CACHE_NAMES.AUTH_SESSION, `${ORIGIN}/api/auth/session`, session('Lena Muster'));
    });

    it('comes from the cache for the first request of that dashboard only', async () => {
      await answeredAtOnce(start());
      // the background check wants the verdict of the server and does not use up the answer
      await expect(answeredAtOnce(askForSession({ cache: 'no-store' }))).resolves.toBeUndefined();
      await expect(answeredAtOnce(askForSession())).resolves.toContain('Lena Muster');
      await expect(answeredAtOnce(askForSession())).resolves.toBeUndefined();
    });

    it('comes from the server for a page that was not started from its copy', async () => {
      await answeredAtOnce(start());
      await expect(answeredAtOnce(askForSession({}, 'other-page'))).resolves.toBeUndefined();
    });
  });
});
