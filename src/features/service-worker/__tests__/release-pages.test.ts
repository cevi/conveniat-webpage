import {
  CACHE_NAMES,
  OFFLINE_ENABLED_FLAG,
  SAVED_PAGE_FLAG,
} from '@/features/service-worker/constants';
import { completeDownloadOfRelease } from '@/features/service-worker/offline-support/prefetch';
import {
  adoptReleasePages,
  deleteDownloadedScripts,
  forgetPageAges,
  keepPreviousBuildFiles,
  loadReleasePages,
} from '@/features/service-worker/offline-support/release-pages';
import { noteUserChange, savePages } from '@/features/service-worker/offline-support/saved-pages';
import type { Serwist } from 'serwist';

jest.mock('@/config/deployment-id', () => ({ deploymentId: 'new' }));
jest.mock('@/features/service-worker/offline-support/map-viewer', () => ({
  normalizeTileUrl: jest.fn(),
}));
const mockExpirationDeleted: string[] = [];
jest.mock('serwist', () => ({
  CacheExpiration: class {
    constructor(private readonly name: string) {}
    delete(): Promise<void> {
      mockExpirationDeleted.push(this.name);
      return Promise.resolve();
    }
  },
}));

const ORIGIN = 'https://conveniat27.ch';
const OLD_PAGES = 'pages-cache-old';
const PRECACHE = 'serwist-precache-v2';
const MAP_PAGE = '/app/map';
const MAP_SCRIPT = '/_next/static/chunks/map-old.js';
const CORE_PAGES = [
  '/app/emergency',
  '/app/emergency/practice',
  '/app/dashboard',
  '/~offline?app-mode=true',
  '/entrypoint?app-mode=true',
  '/app/schedule',
];

const urlOf = (key: RequestInfo | URL): string =>
  new URL(key instanceof Request ? key.url : key, ORIGIN).href;
const pathOf = (key: RequestInfo | URL): string => urlOf(key).slice(ORIGIN.length);

let stores: Map<string, Map<string, Response>>;
const openCache = (name: string): Cache => {
  const entries = stores.get(name) ?? new Map<string, Response>();
  stores.set(name, entries);
  return {
    match: (key: RequestInfo) => Promise.resolve(entries.get(urlOf(key))?.clone()),
    put: (key: RequestInfo, response: Response) => {
      entries.set(urlOf(key), response);
      return Promise.resolve();
    },
    delete: (key: RequestInfo) => Promise.resolve(entries.delete(urlOf(key))),
    keys: () => Promise.resolve([...entries.keys()].map((url) => new Request(url))),
  } as unknown as Cache;
};
const has = (name: string, path: string): boolean => stores.get(name)?.has(ORIGIN + path) === true;
const pagesIn = (name: string): string[] =>
  [...(stores.get(name)?.keys() ?? [])].map((url) => url.slice(ORIGIN.length)).toSorted();

const pageOf = (build: string, text = ''): Response =>
  new Response(
    `<!DOCTYPE html><html data-dpl-id="${build}" lang="de"><body>${text}</body></html>`,
    {
      headers: { 'Content-Type': 'text/html' },
    },
  );

/** Answers a page; by default the server of the new build does. */
let server: (path: string) => Response | Promise<Response>;
let asked: string[];

/** Ends once the work is done, on a fake clock: a page that fails is asked for again later. */
const run = async (work: Promise<unknown>): Promise<void> => {
  const state = { isDone: false };
  const settled = work.finally(() => {
    state.isDone = true;
  });
  settled.catch(() => {});
  for (let step = 0; step < 600 && !state.isDone; step++) await jest.advanceTimersByTimeAsync(500);
  await settled;
};
const install = (): Promise<void> => run(loadReleasePages());

const savePage = (path: string, name = OLD_PAGES): Promise<void> =>
  openCache(name).put(path, pageOf('old'));
const takeDownload = (build = 'old'): Promise<void> =>
  openCache(CACHE_NAMES.OFFLINE_STATUS).put(OFFLINE_ENABLED_FLAG, new Response(build));

describe('the pages of a release', () => {
  const original = {
    caches: globalThis.caches,
    fetch: globalThis.fetch,
    navigator: globalThis.navigator,
    Request: globalThis.Request,
  };

  beforeEach(async () => {
    jest.useFakeTimers();
    stores = new Map();
    asked = [];
    mockExpirationDeleted.length = 0;
    server = (): Response => pageOf('new');
    globalThis.caches = {
      open: (name: string) => Promise.resolve(openCache(name)),
      keys: () => Promise.resolve([...stores.keys()]),
      delete: (name: string) => Promise.resolve(stores.delete(name)),
      match: async (key: RequestInfo) => {
        for (const name of stores.keys()) {
          const match = await openCache(name).match(key);
          if (match) return match;
        }
        return;
      },
    } as unknown as CacheStorage;
    globalThis.fetch = jest.fn((input: RequestInfo | URL) => {
      const path = pathOf(input);
      if (path.includes('_rsc')) return Promise.resolve(new Response('', { status: 404 }));
      if (path.startsWith('/_next/') || path.startsWith('http')) {
        return Promise.resolve(new Response('file'));
      }
      asked.push(path);
      return Promise.resolve(server(path));
    }) as typeof fetch;
    // A worker resolves a relative request URL against its origin; Node throws instead.
    globalThis.Request = class extends original.Request {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        super(typeof input === 'string' ? new URL(input, ORIGIN) : input, init);
      }
    };
    for (const [name, value] of [
      ['location', new URL(ORIGIN)],
      ['navigator', { onLine: true, languages: ['de-CH'] }],
    ] as const) {
      Object.defineProperty(globalThis, name, { value, configurable: true });
    }
    for (const method of ['log', 'warn', 'error'] as const) {
      jest.spyOn(console, method).mockImplementation(() => {});
    }
    // a phone with the installed app
    for (const page of CORE_PAGES) await savePage(page);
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

  describe('while its worker installs', () => {
    it('are loaded next to the ones in use, which stay as they are', async () => {
      await savePage(MAP_PAGE);

      await install();

      expect(pagesIn(CACHE_NAMES.PAGES)).toEqual([...CORE_PAGES, MAP_PAGE].toSorted());
      const old = await openCache(OLD_PAGES).match(MAP_PAGE);
      await expect(old?.text()).resolves.toContain('old');
    });

    it('are all of the download on a phone that took it', async () => {
      await takeDownload();

      await install();

      expect(has(CACHE_NAMES.PAGES, MAP_PAGE)).toBe(true);
      expect(has(CACHE_NAMES.PAGES, '/')).toBe(true);
    });

    it('are none that were only visited on the website', async () => {
      await savePage('/');
      await savePage('/kontakt');

      await install();

      expect(pagesIn(CACHE_NAMES.PAGES)).toEqual(CORE_PAGES.toSorted());
      expect(asked).not.toContain('/kontakt');
    });

    it('are not loaded on a phone that has none yet', async () => {
      stores.clear();
      await install();
      expect(asked).toEqual([]);
    });

    it('include a page that was opened with a query, or in another language', async () => {
      await savePage('/fr/app/map?locationId=1');
      await install();
      expect(has(CACHE_NAMES.PAGES, MAP_PAGE)).toBe(true);
    });

    it('end the installation when Notfall is missing, and the next attempt goes on', async () => {
      server = (path): Response =>
        path === '/app/emergency' ? new Response('', { status: 500 }) : pageOf('new');
      await expect(install()).rejects.toThrow('/app/emergency');
      expect(pagesIn(OLD_PAGES)).toEqual(CORE_PAGES.toSorted());

      server = (): Response => pageOf('new');
      asked = [];
      await install();
      expect(asked).toEqual(['/app/emergency']);
      expect(pagesIn(CACHE_NAMES.PAGES)).toEqual(CORE_PAGES.toSorted());
    });

    it('do not end it when another page is missing', async () => {
      await savePage(MAP_PAGE);
      server = (path): Response =>
        path === MAP_PAGE ? new Response('', { status: 500 }) : pageOf('new');
      await install();
      expect(pagesIn(CACHE_NAMES.PAGES)).toEqual(CORE_PAGES.toSorted());
    });

    it('are asked for again when a server of the previous build answered', async () => {
      let answers = 0;
      server = (): Response => pageOf(answers++ % 3 === 0 ? 'new' : 'old');
      await install();
      for (const page of CORE_PAGES) {
        const saved = await openCache(CACHE_NAMES.PAGES).match(page);
        await expect(saved?.text()).resolves.toContain('data-dpl-id="new"');
      }
    });

    it('end it when only the previous build answers', async () => {
      server = (): Response => pageOf('old');
      await expect(install()).rejects.toThrow('Missing in the new build');
      expect(pagesIn(CACHE_NAMES.PAGES)).toEqual([]);
    });

    it('end it when somebody logs out meanwhile, and are loaded anew for the next user', async () => {
      server = async (path): Promise<Response> => {
        // the worker in charge handles the logout, this one only sees what it notes
        if (path === '/app/schedule') await noteUserChange();
        return pageOf('new', 'Lena');
      };
      await expect(install()).rejects.toThrow('logged in or out');

      server = (): Response => pageOf('new', 'Noah');
      await install();
      for (const key of pagesIn(CACHE_NAMES.PAGES)) {
        const saved = await openCache(CACHE_NAMES.PAGES).match(key);
        await expect(saved?.text()).resolves.toContain('Noah');
      }
    });
  });

  describe('when its worker takes over', () => {
    it('count as saved, so the next start does not load them again', async () => {
      for (const page of CORE_PAGES) {
        await openCache(CACHE_NAMES.OFFLINE_STATUS).put(
          SAVED_PAGE_FLAG + page,
          new Response('old de'),
        );
      }
      await install();
      await adoptReleasePages();
      asked = [];

      await run(savePages('de'));

      expect(asked).toEqual([]);
    });

    it('are dropped when somebody logged out after they were loaded', async () => {
      await install();
      await noteUserChange();

      await adoptReleasePages();

      expect(pagesIn(CACHE_NAMES.PAGES)).toEqual([]);
    });

    it('leave no script of the previous release in the download, and its map files', async () => {
      const assets = openCache(CACHE_NAMES.OFFLINE_ASSETS);
      await assets.put(MAP_SCRIPT, new Response('code'));
      await assets.put('/vector-map/base_style.json', new Response('{}'));

      await deleteDownloadedScripts();

      expect(pagesIn(CACHE_NAMES.OFFLINE_ASSETS)).toEqual(['/vector-map/base_style.json']);
    });

    it('have their age forgotten, those of other builds alone', async () => {
      await install();
      await forgetPageAges();
      expect(mockExpirationDeleted).toEqual([OLD_PAGES]);
    });
  });

  it('leave the scripts of the previous build to its open pages', async () => {
    await openCache(PRECACHE).put(MAP_SCRIPT, new Response('code'));
    await openCache(PRECACHE).put('/_next/static/chunks/both.js', new Response('code'));
    await openCache(PRECACHE).put('/icon.png', new Response('image'));

    await keepPreviousBuildFiles({
      getUrlsToPrecacheKeys: () => new Map([['x', `${ORIGIN}/_next/static/chunks/both.js`]]),
      precacheStrategy: { cacheName: PRECACHE },
    } as Serwist);

    expect(pagesIn(CACHE_NAMES.PREVIOUS_BUILD_FILES)).toEqual([MAP_SCRIPT]);
  });

  describe('that the worker had to leave out', () => {
    it('are loaded at the next start of a phone with the download, and only those', async () => {
      await takeDownload();
      server = (path): Response =>
        path === MAP_PAGE ? new Response('', { status: 500 }) : pageOf('new');
      await install();
      expect(has(CACHE_NAMES.PAGES, MAP_PAGE)).toBe(false);

      server = (): Response => pageOf('new');
      asked = [];
      await run(completeDownloadOfRelease());
      expect(asked).toEqual([MAP_PAGE]);

      asked = [];
      await run(completeDownloadOfRelease());
      expect(asked).toEqual([]);
    });

    it('are left out without the download', async () => {
      await run(completeDownloadOfRelease());
      expect(asked).toEqual([]);
    });
  });
});
