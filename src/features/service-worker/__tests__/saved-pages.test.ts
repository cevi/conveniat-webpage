import { CACHE_NAMES, SAVED_PAGE_FLAG } from '@/features/service-worker/constants';
import { forgetCachedSession } from '@/features/service-worker/offline-support/fetch-handler';
import { clearPersonalCaches } from '@/features/service-worker/offline-support/personal-caches';
import { isOfflineSupportEnabled } from '@/features/service-worker/offline-support/prefetch';
import { savePages } from '@/features/service-worker/offline-support/saved-pages';

// The map module reads the worker's `self.location` on load; no request below is a map tile.
jest.mock('@/features/service-worker/offline-support/map-viewer', () => ({
  normalizeTileUrl: jest.fn(),
}));

const BUILD = 'build-2';
jest.mock('@/config/deployment-id', () => ({ deploymentId: 'build-2' }));

const ORIGIN = 'https://conveniat27.ch';
const PROGRAMME = '/app/schedule';
const NOTFALL = '/app/emergency';
const PAGES = [
  NOTFALL,
  '/app/emergency/practice',
  '/app/dashboard',
  '/~offline?app-mode=true',
  '/entrypoint?app-mode=true',
  PROGRAMME,
];
const CHUNK = '/_next/static/chunks/page.js';

const urlOf = (key: RequestInfo | URL): string =>
  new URL(key instanceof Request ? key.url : key, ORIGIN).href;

const inMemoryCaches = (): CacheStorage => {
  const stores = new Map<string, Map<string, Response>>();
  const open = (name: string): Promise<Cache> => {
    const store = stores.get(name) ?? new Map<string, Response>();
    stores.set(name, store);
    return Promise.resolve({
      match: (key: RequestInfo | URL) => Promise.resolve(store.get(urlOf(key))?.clone()),
      put: (key: RequestInfo | URL, response: Response) => {
        store.set(urlOf(key), response);
        return Promise.resolve();
      },
      delete: (key: RequestInfo | URL) => Promise.resolve(store.delete(urlOf(key))),
      keys: () => Promise.resolve([...store.keys()].map((url) => new Request(url))),
    } as unknown as Cache);
  };
  return {
    open,
    match: () => Promise.resolve(),
    keys: () => Promise.resolve([...stores.keys()]),
    delete: (name: string) => Promise.resolve(stores.delete(name)),
  } as unknown as CacheStorage;
};

/** The page as the server renders it for whoever is logged in. */
let user = 'Lena';
let isServerUp = true;
/** The one page the server has no answer for. */
let missingPage: string | undefined;
let pageLoads: string[] = [];

const answer = (input: RequestInfo | URL): Promise<Response> => {
  const url = new URL(urlOf(input));
  if (!isServerUp || url.pathname === missingPage) {
    return Promise.resolve(new Response('', { status: 404 }));
  }
  const reply = (body: string, type: string): Promise<Response> =>
    Promise.resolve(new Response(body, { headers: { 'Content-Type': type } }));
  if (url.pathname === CHUNK) return reply('chunk', 'text/javascript');
  if (url.searchParams.has('_rsc')) return reply(`payload of ${user}`, 'text/x-component');
  pageLoads.push(url.pathname + url.search);
  return reply(
    `<html data-dpl-id="${BUILD}"><script src="${CHUNK}"></script>${user}</html>`,
    'text/html',
  );
};

const savedPage = async (path: string): Promise<string | undefined> => {
  const pages = await caches.open(CACHE_NAMES.PAGES);
  const page = await pages.match(path);
  return page?.text();
};

const OriginalRequest = globalThis.Request;

/** A worker resolves a path against its own address, Node.js does not. */
class WorkerRequest extends OriginalRequest {
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    super(typeof input === 'string' ? new URL(input, ORIGIN) : input, init);
  }
}

describe('keeping Notfall, the programme and the start page without the offline download', () => {
  const originals = {
    caches: globalThis.caches,
    fetch: globalThis.fetch,
    navigator: globalThis.navigator,
  };

  beforeEach(() => {
    globalThis.caches = inMemoryCaches();
    globalThis.fetch = jest.fn(answer);
    globalThis.Request = WorkerRequest;
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
    Object.defineProperty(globalThis, 'location', { value: new URL(ORIGIN), configurable: true });
    user = 'Lena';
    isServerUp = true;
    missingPage = undefined;
    pageLoads = [];
  });

  afterEach(() => {
    globalThis.caches = originals.caches;
    globalThis.fetch = originals.fetch;
    globalThis.Request = OriginalRequest;
    Object.defineProperty(globalThis, 'navigator', {
      value: originals.navigator,
      configurable: true,
    });
    Reflect.deleteProperty(globalThis, 'location');
  });

  it('keeps the pages and their scripts, and still offers the download', async () => {
    await savePages('de');

    for (const page of PAGES) expect(await savedPage(page)).toContain('Lena');
    const assets = await caches.open(CACHE_NAMES.JS);
    expect(await assets.match(CHUNK)).toBeDefined();
    expect(await isOfflineSupportEnabled()).toBe(false);
  });

  it('loads each page once for all starts of a build', async () => {
    await Promise.all([savePages('de'), savePages('de')]);
    await savePages('de');
    expect(pageLoads).toEqual(PAGES);
  });

  it('loads the pages again that another build saved', async () => {
    const status = await caches.open(CACHE_NAMES.OFFLINE_STATUS);
    for (const page of PAGES) await status.put(SAVED_PAGE_FLAG + page, new Response('build-1 de'));

    await savePages('de');
    expect(pageLoads).toEqual(PAGES);
  });

  it('loads the pages again in another language', async () => {
    await savePages('de');
    await savePages('fr');

    expect(pageLoads).toEqual([...PAGES, ...PAGES]);
  });

  it('tries again on the next start when nothing could be loaded', async () => {
    isServerUp = false;
    await savePages('de');
    expect(await savedPage(NOTFALL)).toBeUndefined();

    isServerUp = true;
    await savePages('de');
    expect(await savedPage(NOTFALL)).toContain('Lena');
  });

  it('keeps Notfall when another page could not be loaded, and asks only for that one again', async () => {
    missingPage = PROGRAMME;
    await savePages('de');
    expect(await savedPage(NOTFALL)).toContain('Lena');
    expect(await savedPage(PROGRAMME)).toBeUndefined();

    missingPage = undefined;
    pageLoads = [];
    await savePages('de');
    expect(pageLoads).toEqual([PROGRAMME]);
  });

  it('keeps nothing of the previous user after a logout, and saves the pages of the next', async () => {
    await savePages('de');

    await clearPersonalCaches();
    await forgetCachedSession();
    expect(await savedPage(NOTFALL)).toBeUndefined();

    user = 'Noah';
    await savePages('de');
    expect(await savedPage(NOTFALL)).toContain('Noah');
  });

  it('loads the pages again when somebody logged in while the first was loading', async () => {
    let releasePage: (() => void) | undefined;
    const held = new Promise<void>((resolve) => {
      releasePage = resolve;
    });
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const response = await answer(input);
      await held;
      return response;
    });
    const saveBeforeLogin = savePages('de');
    await new Promise((resolve) => setTimeout(resolve, 0));
    await forgetCachedSession();
    releasePage?.();
    await saveBeforeLogin;
    // the rest waits for the next start too, or it could still be rendered for the previous user
    expect(pageLoads).toEqual([NOTFALL]);

    user = 'Noah';
    await savePages('de');
    expect(await savedPage(NOTFALL)).toContain('Noah');
  });
});
