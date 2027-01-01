import { handleFetchEvent } from '@/features/service-worker/offline-support/fetch-handler';
import type { Serwist } from 'serwist';

jest.mock('@/features/service-worker/offline-support/map-viewer', () => ({
  normalizeTileUrl: jest.fn(),
}));

let mockBuiltInNumber: string | undefined;
jest.mock('@/config/emergency-phone-number', () => ({
  get BUILT_IN_EMERGENCY_PHONE_NUMBER(): string | undefined {
    return mockBuiltInNumber;
  },
}));

const ORIGIN = 'https://conveniat27.ch';

/** Nothing was ever stored for offline use, not even the offline page. */
const emptyCaches = (): CacheStorage => {
  const emptyCache = {
    match: jest.fn(() => Promise.resolve()),
    keys: jest.fn(() => Promise.resolve([])),
    put: jest.fn(() => Promise.resolve()),
  };
  return {
    open: () => Promise.resolve(emptyCache),
    match: () => Promise.resolve(),
  } as unknown as CacheStorage;
};

/**
 * Opens `path` offline on a phone set to `languages`, with the app's locale cookie set to
 * `localeCookie`, and returns the text of the page the worker writes.
 */
const openOffline = async (
  path: string,
  { languages = ['de-CH'], localeCookie }: { languages?: string[]; localeCookie?: string } = {},
): Promise<string> => {
  Object.defineProperty(globalThis, 'navigator', {
    value: { onLine: false, languages },
    configurable: true,
  });
  Object.defineProperty(globalThis, 'self', {
    value: {
      location: { origin: ORIGIN },
      cookieStore: {
        get: (name: string) =>
          Promise.resolve(
            name === 'next-locale' && localeCookie !== undefined
              ? { value: localeCookie }
              : undefined,
          ),
      },
    },
    configurable: true,
  });

  let answer: Promise<Response> | undefined;
  const event = {
    request: new Request(`${ORIGIN}${path}`, { mode: 'same-origin' }),
    clientId: '',
    resultingClientId: 'client-1',
    respondWith: (response: Promise<Response>): void => {
      answer = response;
    },
    waitUntil: jest.fn(),
  };
  Object.defineProperty(event.request, 'destination', { value: 'document' });
  handleFetchEvent({} as Serwist)(event as unknown as FetchEvent);
  if (answer === undefined) throw new Error('the worker did not answer the page request');
  const response = await answer;
  return response.text();
};

describe('the offline page the worker writes itself', () => {
  const originalCaches = globalThis.caches;
  const originalNavigator = globalThis.navigator;

  beforeEach(() => {
    globalThis.caches = emptyCaches();
  });

  afterEach(() => {
    mockBuiltInNumber = undefined;
    globalThis.caches = originalCaches;
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      configurable: true,
    });
    Reflect.deleteProperty(globalThis, 'self');
  });

  it('speaks German by default', async () => {
    const page = await openOffline('/app/material');

    expect(page).toContain('<html lang="de">');
    expect(page).toContain('Du bist offline');
  });

  it('speaks the language of the address', async () => {
    const page = await openOffline('/fr/programm');

    expect(page).toContain('<html lang="fr">');
    expect(page).toContain('Vous êtes hors ligne');
  });

  it('speaks the language chosen in the app, whatever the phone is set to', async () => {
    const page = await openOffline('/app/material', { languages: ['de-CH'], localeCookie: 'en' });

    expect(page).toContain("You're offline");
  });

  it('reads a German page whose address only starts like a locale as German', async () => {
    const page = await openOffline('/en-route', { languages: ['fr-CH'], localeCookie: 'de' });

    expect(page).toContain('Du bist offline');
  });

  it('speaks the language of the phone when the app has none stored', async () => {
    const page = await openOffline('/app/material', { languages: ['it-CH', 'fr-CH'] });

    expect(page).toContain('Vous êtes hors ligne');
  });

  it('calls the Einsatzzentrale on the number of the build', async () => {
    mockBuiltInNumber = '+41 44 111 11 11';
    const page = await openOffline('/app/material');

    expect(page).toContain(
      'href="tel:+41441111111">Einsatzzentrale anrufen<span>+41 44 111 11 11</span></a>',
    );
    expect(page).not.toContain('112');
  });

  it('calls 112 in a build without a number, and leads back to Home in the app', async () => {
    const page = await openOffline('/fr/app/material');

    expect(page).toContain('href="tel:112">Appeler le numéro d’urgence 112</a>');
    expect(page).toContain('href="/app/dashboard">Aller à l’accueil</a>');
  });

  it('leads back to the homepage in the language of the reader on the website', async () => {
    expect(await openOffline('/programm')).toContain('href="/">Zu Home</a>');
    expect(await openOffline('/fr/programme')).toContain('href="/fr">Aller à l’accueil</a>');
  });

  it('names the deployment in the tab title', async () => {
    const page = await openOffline('/app/material');

    expect(page).toContain('<title>Offline | conveniat27</title>');
  });
});

describe('the reconnecting page while a preview cannot get through', () => {
  const originalFetch = globalThis.fetch;
  const originalNavigator = globalThis.navigator;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      configurable: true,
    });
    Reflect.deleteProperty(globalThis, 'self');
  });

  it('speaks the language of the page being previewed', async () => {
    globalThis.fetch = jest.fn(() => Promise.reject(new TypeError('Failed to fetch')));
    Object.defineProperty(globalThis, 'navigator', {
      value: { onLine: false, languages: ['de-CH'] },
      configurable: true,
    });
    Object.defineProperty(globalThis, 'self', {
      value: { location: { origin: ORIGIN } },
      configurable: true,
    });

    let answer: Promise<Response> | undefined;
    const event = {
      request: new Request(`${ORIGIN}/fr/programme?preview=true`, { mode: 'same-origin' }),
      clientId: '',
      resultingClientId: 'client-1',
      respondWith: (response: Promise<Response>): void => {
        answer = response;
      },
      waitUntil: jest.fn(),
    };
    Object.defineProperty(event.request, 'mode', { value: 'navigate' });
    handleFetchEvent({} as Serwist)(event as unknown as FetchEvent);
    if (answer === undefined) throw new Error('the worker did not answer the page request');
    const response = await answer;

    expect(response.status).toBe(503);
    await expect(response.text()).resolves.toContain('Reconnexion en cours');
  });
});
