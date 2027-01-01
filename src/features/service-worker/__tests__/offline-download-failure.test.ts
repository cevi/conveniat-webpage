import { deploymentId } from '@/config/deployment-id';
import { CACHE_NAMES, OFFLINE_ENABLED_FLAG } from '@/features/service-worker/constants';
import { offlineRegistry } from '@/features/service-worker/offline-support/offline-registry';
import {
  cancelRunningDownload,
  prefetchOfflinePages,
} from '@/features/service-worker/offline-support/prefetch';

const ORIGIN = 'https://conveniat27.ch';
const MAP_TILE = 'https://vectortiles0.geo.admin.ch/tiles/1.pbf';

const urlOf = (key: RequestInfo | URL): string =>
  new URL(key instanceof Request ? key.url : key, ORIGIN).href;

const NEVER = new Promise<never>(() => {});

/** Answers a request of the download by its path; rejects or hangs to fail it. */
type Server = (path: string, init: RequestInit) => Promise<Response>;

const noNetwork = (): Promise<never> => Promise.reject(new TypeError('Failed to fetch'));

/** Every page of a release and its script; anything else is a file. */
const release =
  (version: string) =>
  (path: string): Promise<Response> =>
    Promise.resolve(
      new Response(
        path.startsWith('/_next/') || path.startsWith('https:')
          ? 'file'
          : `<html data-dpl-id="${deploymentId}">${version} <script src="/_next/static/chunks/${version}.js"></script></html>`,
      ),
    );

/** Runs a download on a fake clock. Returns whether it succeeded. */
const download = async (): Promise<boolean> => {
  let result: boolean | undefined;
  void prefetchOfflinePages('client', jest.fn()).then((saved) => {
    result = saved;
  });
  for (let second = 0; second < 600 && result === undefined; second++) {
    await jest.advanceTimersByTimeAsync(1000);
  }
  if (result === undefined) throw new Error('the download never ended');
  return result;
};

/** A Cache Storage that keeps the bodies by cache name and URL. */
const createCaches = (stored: Map<string, string>): CacheStorage => {
  const read = (key: string): Response | undefined => {
    const body = stored.get(key);
    return body === undefined ? undefined : new Response(body);
  };
  return {
    open: (name: string) =>
      Promise.resolve({
        match: (key: RequestInfo | URL) => Promise.resolve(read(`${name} ${urlOf(key)}`)),
        put: async (key: RequestInfo | URL, response: Response) => {
          stored.set(`${name} ${urlOf(key)}`, await response.text());
        },
      }),
    match: (key: RequestInfo | URL) =>
      Promise.resolve(
        read([...stored.keys()].find((entry) => entry.endsWith(` ${urlOf(key)}`)) ?? ''),
      ),
  } as unknown as CacheStorage;
};

describe('whether the offline download succeeded', () => {
  const original = {
    caches: globalThis.caches,
    fetch: globalThis.fetch,
    navigator: globalThis.navigator,
    Request: globalThis.Request,
  };
  let stored: Map<string, string>;
  let server: Server;

  const page = (path: string): string | undefined =>
    stored.get(`${CACHE_NAMES.PAGES} ${ORIGIN}${path}`);
  const isMarkedDone = (): boolean =>
    stored.has(`${CACHE_NAMES.OFFLINE_STATUS} ${ORIGIN}${OFFLINE_ENABLED_FLAG}`);

  beforeAll(() => {
    offlineRegistry.register('test-map', { precacheAssets: [MAP_TILE] });
  });

  beforeEach(() => {
    jest.useFakeTimers();
    stored = new Map();
    server = release('v1');
    globalThis.caches = createCaches(stored);
    globalThis.fetch = jest.fn((input: string, init: RequestInit) =>
      Promise.race([
        server(input.replace(ORIGIN, ''), init),
        new Promise<never>((_, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          );
        }),
      ]),
    ) as unknown as typeof fetch;
    // A worker resolves a relative request URL against its origin; Node throws instead.
    globalThis.Request = class extends original.Request {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        super(typeof input === 'string' ? new URL(input, ORIGIN) : input, init);
      }
    };
    Object.defineProperty(globalThis, 'navigator', {
      value: { onLine: true, languages: ['de-CH'] },
      configurable: true,
    });
    Object.defineProperty(globalThis, 'location', { value: new URL(ORIGIN), configurable: true });
    for (const method of ['log', 'warn', 'error'] as const) {
      jest.spyOn(console, method).mockImplementation(() => {});
    }
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    globalThis.caches = original.caches;
    globalThis.fetch = original.fetch;
    globalThis.Request = original.Request;
    Object.defineProperty(globalThis, 'navigator', {
      value: original.navigator,
      configurable: true,
    });
    Reflect.deleteProperty(globalThis, 'location');
  });

  it('fails when every request fails, and succeeds on a retry once they are answered', async () => {
    server = noNetwork;
    expect(await download()).toBe(false);
    expect(isMarkedDone()).toBe(false);

    server = release('v1');
    expect(await download()).toBe(true);
    expect(isMarkedDone()).toBe(true);
    expect(page('/app/schedule')).toContain('v1');
  });

  it.each(['/app/schedule', '/app/emergency'])('fails without %s', async (missing) => {
    server = (path): Promise<Response> => (path === missing ? noNetwork() : release('v1')(path));

    expect(await download()).toBe(false);
    expect(isMarkedDone()).toBe(false);
  });

  it('fails when a page is there but its script is not', async () => {
    server = (path): Promise<Response> =>
      path.startsWith('/_next/') ? noNetwork() : release('v1')(path);

    expect(await download()).toBe(false);
  });

  it('fails, and keeps the working page, when the script of a new release is not there', async () => {
    await download();

    server = (path): Promise<Response> =>
      path === '/_next/static/chunks/v2.js'
        ? Promise.resolve(new Response('', { status: 404 }))
        : release('v2')(path);

    expect(await download()).toBe(false);
    expect(page('/app/schedule')).toContain('v1');
  });

  it('succeeds without a map tile and without a page the deployment does not have', async () => {
    server = (path): Promise<Response> => {
      if (path === MAP_TILE) return noNetwork();
      if (path === '/app/story') return Promise.resolve(new Response('', { status: 404 }));
      return release('v1')(path);
    };

    expect(await download()).toBe(true);
    expect(isMarkedDone()).toBe(true);
  });

  it('keeps an earlier download when a repeat fails', async () => {
    await download();

    server = noNetwork;
    expect(await download()).toBe(false);

    expect(isMarkedDone()).toBe(true);
    expect(page('/app/schedule')).toContain('v1');
  });

  it('keeps a working page rather than one of a new release without its script', async () => {
    await download();

    server = (path): Promise<Response> =>
      path === '/_next/static/chunks/v2.js' ? noNetwork() : release('v2')(path);
    expect(await download()).toBe(false);

    expect(page('/app/schedule')).toContain('v1');
  });

  it('is joined, not repeated, by a page that asks while it runs', async () => {
    const listener = jest.fn();
    const first = prefetchOfflinePages('client', jest.fn());
    const second = prefetchOfflinePages('next-client', listener);
    await jest.advanceTimersByTimeAsync(5000);

    expect(await Promise.all([first, second])).toEqual([true, true]);
    expect(listener).toHaveBeenCalled();
    const schedule = jest
      .mocked(globalThis.fetch)
      .mock.calls.filter(([url]) => url === '/app/schedule');
    expect(schedule).toHaveLength(1);
  });

  it('asks for nothing more once it is cancelled, and the next one starts afresh', async () => {
    let answer: (() => void) | undefined;
    const isAnswered = new Promise<void>((resolve) => {
      answer = resolve;
    });
    server = (path): Promise<Response> => isAnswered.then(() => release('v1')(path));
    const cancelled = prefetchOfflinePages('client', jest.fn());
    await jest.advanceTimersByTimeAsync(10);
    cancelRunningDownload();
    answer?.();
    await jest.advanceTimersByTimeAsync(5000);

    expect(await cancelled).toBe(false);
    expect(isMarkedDone()).toBe(false);
    expect(jest.mocked(globalThis.fetch)).not.toHaveBeenCalledWith(MAP_TILE, expect.anything());
    expect(await download()).toBe(true);
  });

  it('has few requests open at a time while the user does something else', async () => {
    let open = 0;
    let most = 0;
    server = async (path): Promise<Response> => {
      open++;
      most = Math.max(most, open);
      await new Promise((resolve) => setTimeout(resolve, 100));
      open--;
      return release('v1')(path);
    };
    const saved = prefetchOfflinePages('client', jest.fn(), undefined, true);
    await jest.advanceTimersByTimeAsync(60_000);

    expect(await saved).toBe(true);
    expect(most).toBeLessThanOrEqual(2);
  });

  it('ends within a minute or so when no request is ever answered', async () => {
    server = (): Promise<never> => NEVER;

    const startedAt = Date.now();
    expect(await download()).toBe(false);
    expect(Date.now() - startedAt).toBeLessThan(75_000);
  });

  it('ends when the answers start and then stall', async () => {
    // the abort of a fetch also ends the body it is still reading
    server = (_path, init): Promise<Response> =>
      Promise.resolve(
        new Response(
          new ReadableStream({
            start(controller): void {
              controller.enqueue(new TextEncoder().encode('<html>'));
              init.signal?.addEventListener('abort', () =>
                controller.error(new DOMException('aborted', 'AbortError')),
              );
            },
          }),
        ),
      );

    expect(await download()).toBe(false);
  });
});
