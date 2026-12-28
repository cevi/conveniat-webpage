import { handleFetchEvent } from '@/features/service-worker/offline-support/fetch-handler';
import type { Serwist } from 'serwist';

jest.mock('@/features/service-worker/offline-support/map-viewer', () => ({
  normalizeTileUrl: jest.fn(),
}));

const ORIGIN = 'https://conveniat27.ch';

/** Nothing was ever stored for offline use, not even the manifest. */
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

describe('the manifest the worker writes itself', () => {
  const originalCaches = globalThis.caches;
  const originalNavigator = globalThis.navigator;

  beforeEach(() => {
    globalThis.caches = emptyCaches();
  });

  afterEach(() => {
    globalThis.caches = originalCaches;
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      configurable: true,
    });
    Reflect.deleteProperty(globalThis, 'self');
  });

  /** Asks for the manifest offline and returns the answer the worker writes. */
  const openManifestOffline = async (): Promise<Response> => {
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
      request: new Request(`${ORIGIN}/manifest.webmanifest`, { mode: 'same-origin' }),
      clientId: '',
      resultingClientId: 'client-1',
      respondWith: (response: Promise<Response>): void => {
        answer = response;
      },
      waitUntil: jest.fn(),
    };
    handleFetchEvent({} as Serwist)(event as unknown as FetchEvent);
    if (answer === undefined) throw new Error('the worker did not answer the manifest request');
    return answer;
  };

  it('names the deployment the worker runs on', async () => {
    const response = await openManifestOffline();

    const manifest = JSON.parse(await response.text()) as { name: string; short_name: string };
    expect(manifest.name).toBe('conveniat27');
    expect(manifest.short_name).toBe('conveniat27');
  });
});
