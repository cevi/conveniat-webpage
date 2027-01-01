import { CACHE_NAMES, OFFLINE_ENABLED_FLAG } from '@/features/service-worker/constants';
import { realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

/** Runs the real worker with the real Serwist; the browser around it is a stand-in. */

const ORIGIN = 'https://conveniat27.ch';
const APP = 'Mozilla/5.0 Conveniat27App/1.0';
const BROWSER = 'Mozilla/5.0';

const FAILED = '5:E{"digest":"4218104096"}\n';
const REDIRECTED = '5:E{"digest":"NEXT_REDIRECT;replace;/fr/accueil;307;"}\n';
const NOT_FOUND = '5:E{"digest":"NEXT_HTTP_ERROR_FALLBACK;404"}\n';
/** A row of long text, which states its length in bytes and has no line break after it. */
const longText = (text: string): string => `7:T${Buffer.byteLength(text).toString(16)},${text}`;

const script = (chunk: [number, string]): string =>
  `<script>self.__next_f.push(${JSON.stringify(chunk).replaceAll('<', String.raw`\u003c`)})</script>`;

/** A document as Next.js sends it, with its Flight data in one script per chunk. */
const page = (text: string, ...flight: (string | [number, string])[]): Response =>
  new Response(
    `<!DOCTYPE html><html><body><p>${text}</p><script>(self.__next_f=self.__next_f||[]).push([0])</script>${[
      `0:{"text":"${text}"}\n`,
      ...flight,
    ]
      .map((chunk) => script(typeof chunk === 'string' ? [1, chunk] : chunk))
      .join('')}</body></html>`,
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  );

const payload = (text: string, ...flight: string[]): Response =>
  new Response(`0:{"text":"${text}"}\n${flight.join('')}`, {
    headers: { 'Content-Type': 'text/x-component' },
  });

const answerDownload = (url: string, text: string, ...flight: string[]): Response =>
  (url.includes('_rsc') ? payload : page)(text, ...flight);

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

const saved = (name: string, url: string): Promise<string | undefined> =>
  openCache(name)
    .match(url)
    .then((response) => response?.text());

let server: (url: string) => Response;
let answerFetch: (event: FetchEvent) => void;

/** Loads a page, or asks for its RSC payload, and waits until the worker is done with it. */
const load = async (
  url: string,
  { userAgent = BROWSER, isRsc = false } = {},
): Promise<string | undefined> => {
  const request = new Request(`${ORIGIN}${url}`, {
    headers: { 'user-agent': userAgent, ...(isRsc ? { RSC: '1' } : {}) },
  });
  if (!isRsc) {
    Object.defineProperty(request, 'destination', { value: 'document' });
    Object.defineProperty(request, 'mode', { value: 'navigate' });
  }
  let answer: Promise<Response> | undefined;
  const background: Promise<unknown>[] = [];
  answerFetch(
    Object.assign(new FetchEvent('fetch', { request }), {
      request,
      clientId: '',
      resultingClientId: isRsc ? '' : 'page',
      respondWith: (response: Promise<Response>): void => {
        answer = response;
      },
      waitUntil: (work: Promise<unknown>): void => {
        background.push(work);
      },
    }),
  );
  const response = await answer;
  const shown = await response?.text();
  // work can add more work while it runs
  for (const work of background) await work;
  return shown;
};

/** The text of a page that needs a script. */
const NEWER_WITH_SCRIPT = 'newer<script src="/_next/static/b.js"></script>';

/** The ways a page or its payload gets into a cache while someone uses the site. */
const WAYS = [
  ['a page of the website', CACHE_NAMES.PAGES, '/kontakt', {}, page],
  ['a page of the app', CACHE_NAMES.PAGES, '/app/emergency', { userAgent: APP }, page],
  [
    'an RSC payload of the app',
    CACHE_NAMES.RSC,
    '/app/emergency?_rsc=a1',
    { userAgent: APP, isRsc: true },
    payload,
  ],
] as const;

describe('a page that failed to render on the server', () => {
  let prefetch: typeof import('@/features/service-worker/offline-support/prefetch');

  beforeAll(async () => {
    // only Serwist depends on `idb`, so it resolves from there and not from this file
    const serwistPackage = realpathSync(path.resolve('node_modules/serwist/package.json'));
    jest.doMock(createRequire(serwistPackage).resolve('idb'), () => ({
      openDB: (): Promise<unknown> =>
        Promise.resolve({
          transaction: (): unknown => ({
            store: {
              put: (): Promise<void> => Promise.resolve(),
              index: (): unknown => ({ openCursor: (): Promise<void> => Promise.resolve() }),
            },
            done: Promise.resolve(),
          }),
        }),
      deleteDB: (): Promise<void> => Promise.resolve(),
    }));
    class ExtendableEventStub extends Event {}
    const NodeRequest = globalThis.Request;
    Object.assign(globalThis, {
      self: globalThis,
      location: new URL(`${ORIGIN}/sw.js`),
      __WB_DISABLE_DEV_LOGS: true,
      ExtendableEvent: ExtendableEventStub,
      FetchEvent: class extends ExtendableEventStub {},
      // a worker resolves a relative address against its own; Node throws instead
      Request: class extends NodeRequest {
        constructor(input: RequestInfo | URL, init?: RequestInit) {
          super(typeof input === 'string' ? new URL(input, ORIGIN) : input, init);
        }
      },
      registration: { installing: null, waiting: null },
      caches: {
        open: (name: string) => Promise.resolve(openCache(name)),
        match: async (key: RequestInfo, { cacheName }: MultiCacheQueryOptions = {}) => {
          for (const name of cacheName === undefined ? cacheStore.keys() : [cacheName]) {
            const match = await openCache(name).match(key);
            if (match) return match;
          }
          return;
        },
      },
      clients: { matchAll: () => Promise.resolve([]), get: () => Promise.resolve() },
      skipWaiting: () => Promise.resolve(),
      addEventListener: (type: string, listener: (event: FetchEvent) => void): void => {
        if (type === 'fetch') answerFetch = listener;
      },
      fetch: (input: RequestInfo | URL) =>
        Promise.resolve(server(absoluteUrl(input).replace(ORIGIN, ''))),
    });
    Object.defineProperty(globalThis, 'navigator', {
      value: { onLine: true, languages: ['de-CH'] },
      configurable: true,
    });
    for (const method of ['log', 'warn', 'error'] as const) {
      jest.spyOn(console, method).mockImplementation(() => {});
    }
    await import('@/features/service-worker/sw');
    prefetch = await import('@/features/service-worker/offline-support/prefetch');
  });

  beforeEach(() => cacheStore.clear());

  describe.each(WAYS)('%s', (_way, cacheName, url, options, render) => {
    it('is shown, but does not replace the saved copy', async () => {
      server = (): Response => render('good');
      await load(url, options);
      server = (): Response => render('broken', FAILED);

      await expect(load(url, options)).resolves.toContain('broken');
      await expect(saved(cacheName, url)).resolves.toContain('good');
    });

    it('is not saved when there is no copy yet', async () => {
      server = (): Response => render('broken', FAILED);
      await load(url, options);
      await expect(saved(cacheName, url)).resolves.toBeUndefined();
    });

    it('is replaced by the next good one where an earlier worker saved it', async () => {
      await openCache(cacheName).put(`${ORIGIN}${url}`, render('broken', FAILED));
      server = (): Response => render('good');
      await load(url, options);
      await expect(saved(cacheName, url)).resolves.toContain('good');
    });

    it.each([
      ['redirects', REDIRECTED],
      ['says that there is no such page', NOT_FOUND],
      ['has an error row as the text of an editor', longText(`Zürich\n${FAILED}`)],
      ['has Flight data of an unknown format', '5:E?\n'],
    ])('is not what it is when it %s: saved', async (_case, flight) => {
      server = (): Response => render('good', flight);
      await load(url, options);
      await expect(saved(cacheName, url)).resolves.toContain('good');
    });

    it('is recognised right after long text, which ends without a line break', async () => {
      server = (): Response => render('broken', longText('Grüezi'), FAILED);
      await load(url, options);
      await expect(saved(cacheName, url)).resolves.toBeUndefined();
    });
  });

  // the same two ways for a page that rendered, but whose script does not arrive
  it.each(WAYS.filter(([, cacheName]) => cacheName === CACHE_NAMES.PAGES))(
    'is no worse than one without its script: %s does not replace the saved copy then',
    async (_way, cacheName, url, options) => {
      server = (): Response => page('good');
      await load(url, options);

      server = (asked): Response =>
        asked.startsWith('/_next/') ? new Response('', { status: 404 }) : page(NEWER_WITH_SCRIPT);
      await expect(load(url, options)).resolves.toContain('newer');
      await expect(saved(cacheName, url)).resolves.toContain('good');

      server = (asked): Response =>
        asked.startsWith('/_next/') ? new Response('code') : page(NEWER_WITH_SCRIPT);
      await load(url, options);
      await expect(saved(cacheName, url)).resolves.toContain('newer');
    },
  );

  it('is recognised when its row is split over two scripts, and after binary data', async () => {
    server = (): Response =>
      page('broken', [3, btoa('9:o3,\u0001\n\u0002')], '5:E{"dig', 'est":"1"}\n');
    await load('/kontakt');
    await expect(saved(CACHE_NAMES.PAGES, '/kontakt')).resolves.toBeUndefined();
  });

  it('leaves the dashboard of the previous user distrusted', async () => {
    const isDistrusted = async (): Promise<boolean> =>
      (await saved(CACHE_NAMES.OFFLINE_STATUS, '/saved-start-of-other-user')) !== undefined;
    await openCache(CACHE_NAMES.OFFLINE_STATUS).put(
      '/saved-start-of-other-user',
      new Response('1'),
    );

    server = (): Response => page('broken', FAILED);
    await load('/app/dashboard', { userAgent: APP });
    await expect(isDistrusted()).resolves.toBe(true);

    server = (): Response => page('good');
    await load('/app/dashboard', { userAgent: APP });
    await expect(isDistrusted()).resolves.toBe(false);
  });

  it('keeps its copy in the offline download, which is then not complete', async () => {
    server = (url): Response => answerDownload(url, 'good');
    await expect(prefetch.prefetchOfflinePages()).resolves.toBe(true);
    await openCache(CACHE_NAMES.OFFLINE_STATUS).delete(OFFLINE_ENABLED_FLAG);

    server = (url): Response =>
      url.startsWith('/app/emergency')
        ? answerDownload(url, 'broken', FAILED)
        : answerDownload(url, 'newer');
    await expect(prefetch.prefetchOfflinePages()).resolves.toBe(false);

    await expect(saved(CACHE_NAMES.PAGES, '/app/emergency')).resolves.toContain('good');
    await expect(saved(CACHE_NAMES.RSC, '/app/emergency?_rsc')).resolves.toContain('good');
    await expect(saved(CACHE_NAMES.PAGES, '/app/schedule')).resolves.toContain('newer');
    await expect(prefetch.isOfflineSupportEnabled()).resolves.toBe(false);
  });
});
