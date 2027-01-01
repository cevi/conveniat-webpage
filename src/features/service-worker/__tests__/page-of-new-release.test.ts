import { CACHE_NAMES } from '@/features/service-worker/constants';
import type { Serwist } from 'serwist';

jest.mock('@/features/service-worker/offline-support/map-viewer', () => ({
  normalizeTileUrl: jest.fn(),
}));

const ORIGIN = 'https://conveniat27.ch';
const DASHBOARD = '/app/dashboard';
const script = (release: string): string => `/_next/static/chunks/${release}.js`;

jest.mock('@/config/deployment-id', () => ({ deploymentId: 'own' }));

const dashboardOf = (release: string, text = 'newer'): Response =>
  new Response(
    `<!DOCTYPE html><html data-dpl-id="${release}" lang="de"><body>${text}<script src="${script(release)}?dpl=${release}"></script></body></html>`,
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  );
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
  /** The dashboard as the server answers it. */
  let answer: Response;

  beforeEach(async () => {
    stores.clear();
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
      fetch: () => Promise.resolve(answer),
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
    await openCache(CACHE_NAMES.PAGES).put(DASHBOARD, dashboardOf('own', 'older'));
  });

  afterEach(() => jest.restoreAllMocks());

  /** Opens the dashboard and waits until the worker is done with it. Returns what was shown. */
  const open = async (server: Response, meanwhile?: () => Promise<void>): Promise<string> => {
    answer = server;
    const request = new Request(DASHBOARD, { headers: { 'user-agent': 'Conveniat27App/1.0' } });
    Object.defineProperty(request, 'destination', { value: 'document' });
    Object.defineProperty(request, 'mode', { value: 'navigate' });
    let shown: Promise<Response> | undefined;
    const work: Promise<unknown>[] = [];
    handler.handleFetchEvent({} as Serwist)({
      request,
      clientId: '',
      resultingClientId: 'phone',
      respondWith: (response: Promise<Response>) => {
        shown = response;
      },
      waitUntil: (promise: Promise<unknown>) => {
        work.push(promise);
      },
    } as unknown as FetchEvent);
    const page = await shown;
    await meanwhile?.();
    const text = (await page?.text()) ?? '';
    await Promise.all(work);
    return text;
  };

  it('is shown, but not saved: this worker has no scripts for it', async () => {
    await expect(open(dashboardOf('next'))).resolves.toContain('newer');
    await expect(savedDashboard()).resolves.toContain('older');
  });

  it('is not saved on a phone without the page either', async () => {
    await openCache(CACHE_NAMES.PAGES).delete(DASHBOARD);
    await open(dashboardOf('next'));
    await expect(savedDashboard()).resolves.toBeUndefined();
  });

  it('is saved by the worker of the same release', async () => {
    await open(dashboardOf('own'));
    await expect(savedDashboard()).resolves.toContain('newer');
  });

  it('is not saved for the next user when somebody logs in while it arrives', async () => {
    let finish: (() => void) | undefined;
    const body = new ReadableStream<Uint8Array>({
      start(controller): void {
        finish = (): void => {
          void dashboardOf('own')
            .arrayBuffer()
            .then((bytes) => {
              controller.enqueue(new Uint8Array(bytes));
              controller.close();
            });
        };
      },
    });
    const slowPage = new Response(body, { headers: { 'Content-Type': 'text/html' } });
    await open(slowPage, async () => {
      await handler.forgetCachedSession();
      finish?.();
    });
    await expect(savedDashboard()).resolves.toContain('older');
  });
});
