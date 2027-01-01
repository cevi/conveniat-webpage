import { deploymentId } from '@/config/deployment-id';
import { CACHE_NAMES, OFFLINE_ENABLED_FLAG } from '@/features/service-worker/constants';

const ORIGIN = 'https://conveniat27.ch';
const LIST = `${ORIGIN}/app/schedule`;
const MAP = `${ORIGIN}/app/map`;
const TILE = 'https://vectortiles0.geo.admin.ch/tiles/1/1/1.pbf';

const page = (lang: string): Response =>
  new Response(
    `<!DOCTYPE html><html data-dpl-id="${deploymentId}" class="font" lang="${lang}"><body>${lang}</body></html>`,
    {
      headers: { 'content-type': 'text/html' },
    },
  );

let keepSavedPagesInLanguage: typeof import('@/features/service-worker/offline-support/saved-language').keepSavedPagesInLanguage;
let cancelRunningDownload: typeof import('@/features/service-worker/offline-support/prefetch').cancelRunningDownload;
let stores: Map<string, Map<string, Response>>;
/** The locale cookie, which decides what the server answers. */
let cookie: string;
let fetched: string[];
/** Answers in place of the server, for one address. */
let answers: Map<string, () => Promise<Response>>;

const keyOf = (key: RequestInfo | URL): string =>
  new URL(typeof key === 'string' || key instanceof URL ? key : key.url, ORIGIN).href;

const storeOf = (name: string): Map<string, Response> => {
  const store = stores.get(name) ?? new Map<string, Response>();
  stores.set(name, store);
  return store;
};

const save = (url: string, response: Response, name: string = CACHE_NAMES.PAGES): void => {
  storeOf(name).set(keyOf(url), response);
};

const savedLanguages = async (): Promise<Record<string, string | undefined>> => {
  const result: Record<string, string | undefined> = {};
  for (const [url, saved] of storeOf(CACHE_NAMES.PAGES)) {
    const html = await saved.clone().text();
    result[url.replace(ORIGIN, '')] = /lang="(\w+)"/.exec(html)?.[1];
  }
  return result;
};

describe('the pages saved for offline use after a switch of the language', () => {
  const original = {
    caches: globalThis.caches,
    fetch: globalThis.fetch,
    navigator: globalThis.navigator,
  };

  beforeEach(async () => {
    stores = new Map();
    cookie = 'de';
    fetched = [];
    answers = new Map();
    globalThis.caches = {
      open: (name: string) =>
        Promise.resolve({
          match: (key: RequestInfo) => Promise.resolve(storeOf(name).get(keyOf(key))?.clone()),
          put: (key: RequestInfo, response: Response) => {
            storeOf(name).set(keyOf(key), response);
            return Promise.resolve();
          },
          keys: () => Promise.resolve([...storeOf(name).keys()].map((url) => new Request(url))),
          delete: (key: RequestInfo) => Promise.resolve(storeOf(name).delete(keyOf(key))),
        }),
      match: () => Promise.resolve(),
    } as unknown as CacheStorage;
    for (const [name, value] of [
      ['location', new URL(ORIGIN)],
      ['navigator', { onLine: true, languages: ['de-CH'] }],
    ] as const) {
      Object.defineProperty(globalThis, name, { value, configurable: true });
    }
    globalThis.fetch = jest.fn((input: string) => {
      const url = keyOf(input);
      if (url.includes('_rsc')) {
        return Promise.resolve(
          new Response(cookie, { headers: { 'content-type': 'text/x-component' } }),
        );
      }
      fetched.push(url.replace(ORIGIN, ''));
      return answers.get(url)?.() ?? Promise.resolve(page(cookie));
    }) as typeof fetch;
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});

    // the worker keeps its state in memory
    jest.resetModules();
    ({ keepSavedPagesInLanguage } =
      await import('@/features/service-worker/offline-support/saved-language'));
    ({ cancelRunningDownload } =
      await import('@/features/service-worker/offline-support/prefetch'));
  });

  afterEach(() => {
    globalThis.caches = original.caches;
    globalThis.fetch = original.fetch;
    Object.defineProperty(globalThis, 'navigator', {
      value: original.navigator,
      configurable: true,
    });
    Reflect.deleteProperty(globalThis, 'location');
    jest.restoreAllMocks();
  });

  it('are fetched again in the new language, without the tiles of the map', async () => {
    save(LIST, page('de'));
    save(MAP, page('de'));
    save(TILE, new Response('tile'), CACHE_NAMES.MAP_TILES);
    save(`${LIST}?_rsc=abc`, new Response('de'), CACHE_NAMES.RSC);

    cookie = 'fr';
    await keepSavedPagesInLanguage('fr');

    expect(await savedLanguages()).toEqual({ '/app/schedule': 'fr', '/app/map': 'fr' });
    expect(fetched.toSorted()).toEqual(['/app/map', '/app/schedule']);
    // the German payload would answer a link before the French page does
    expect(storeOf(CACHE_NAMES.RSC).has(`${LIST}?_rsc=abc`)).toBe(false);
  });

  it('are left alone when they are in that language already', async () => {
    save(LIST, page('fr'));
    save(`${ORIGIN}/kontakt`, page('de'));

    await keepSavedPagesInLanguage('fr');

    expect(fetched).toEqual([]);
  });

  it('leave no payload in the old language, whatever the page itself is in', async () => {
    const settings = `${ORIGIN}/app/settings`;
    // the switch loads the settings again, and the list was only ever opened by a link
    save(settings, page('fr'));
    save(`${settings}?_rsc=abc`, new Response('de'), CACHE_NAMES.RSC);
    save(`${LIST}?_rsc=abc`, new Response('de'), CACHE_NAMES.RSC);

    cookie = 'fr';
    await keepSavedPagesInLanguage('fr');

    const payloads = await Promise.all(
      [...storeOf(CACHE_NAMES.RSC).values()].map((payload) => payload.clone().text()),
    );
    expect(new Set(payloads)).toEqual(new Set(['fr']));
    expect(await savedLanguages()).toEqual({ '/app/settings': 'fr', '/app/schedule': 'fr' });

    // and the next start has nothing left to do
    fetched = [];
    await keepSavedPagesInLanguage('fr');
    expect(fetched).toEqual([]);
  });

  it('all stay in the old language when one cannot be had, and the next start gets them', async () => {
    save(LIST, page('de'));
    save(MAP, page('de'));
    cookie = 'fr';
    // a captive portal, or any page that is not the one asked for
    answers.set(MAP, () => Promise.resolve(page('it')));
    await keepSavedPagesInLanguage('fr');
    expect(await savedLanguages()).toEqual({ '/app/schedule': 'de', '/app/map': 'de' });

    answers.clear();
    await keepSavedPagesInLanguage('fr');
    expect(await savedLanguages()).toEqual({ '/app/schedule': 'fr', '/app/map': 'fr' });
  });

  it('end in the language chosen last, each fetched once for it', async () => {
    save(LIST, page('de'));
    cookie = 'fr';
    const french = Promise.withResolvers<Response>();
    answers.set(LIST, () => {
      answers.clear();
      return french.promise;
    });
    const first = keepSavedPagesInLanguage('fr');
    await new Promise((resolve) => setTimeout(resolve, 0));

    cookie = 'en';
    const second = keepSavedPagesInLanguage('en');
    french.resolve(page('fr'));
    await Promise.all([first, second]);

    expect(await savedLanguages()).toEqual({ '/app/schedule': 'en' });
    expect(fetched).toEqual(['/app/schedule', '/app/schedule']);
  });

  it('are not fetched for a reader who switches there and back', async () => {
    save(LIST, page('de'));
    await keepSavedPagesInLanguage('de');
    expect(fetched).toEqual([]);
  });

  it('get the homepage of the language only with an offline download', async () => {
    cookie = 'fr';
    await keepSavedPagesInLanguage('fr');
    expect(fetched).toEqual([]);

    save(OFFLINE_ENABLED_FLAG, new Response('true'), CACHE_NAMES.OFFLINE_STATUS);
    await keepSavedPagesInLanguage('fr');
    expect(await savedLanguages()).toEqual({ '/fr': 'fr' });
    expect([...storeOf(CACHE_NAMES.RSC).keys()].toSorted()).toEqual([
      `${ORIGIN}/fr`,
      `${ORIGIN}/fr?_rsc`,
    ]);
  });

  it('never come back after a logout', async () => {
    save(LIST, page('de'));
    cookie = 'fr';
    answers.set(LIST, () => {
      cancelRunningDownload();
      storeOf(CACHE_NAMES.PAGES).clear();
      return Promise.resolve(page('fr'));
    });

    await keepSavedPagesInLanguage('fr');

    expect(await savedLanguages()).toEqual({});
  });
});
