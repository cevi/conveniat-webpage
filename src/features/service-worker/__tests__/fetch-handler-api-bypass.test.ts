import { handleFetchEvent } from '@/features/service-worker/offline-support/fetch-handler';
import type { Serwist } from 'serwist';

// The map module reads the worker's `self.location` on load; no request below is a map tile.
jest.mock('@/features/service-worker/offline-support/map-viewer', () => ({
  normalizeTileUrl: jest.fn(),
}));

const ORIGIN = 'https://conveniat27.ch';

interface FakeFetchEvent {
  request: Request;
  clientId: string;
  resultingClientId: string;
  respondWith: jest.Mock;
  waitUntil: jest.Mock;
}

const dispatch = (path: string, init?: RequestInit): FakeFetchEvent => {
  const event: FakeFetchEvent = {
    request: new Request(`${ORIGIN}${path}`, init),
    clientId: '',
    resultingClientId: '',
    // only whether it answers counts here, and there are no caches to answer from
    respondWith: jest.fn((answer: Promise<Response>) => void answer.catch(() => {})),
    waitUntil: jest.fn(),
  };
  handleFetchEvent({} as Serwist)(event as unknown as FetchEvent);
  return event;
};

describe('service worker API routing', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = jest.fn().mockResolvedValue(new Response('{}'));
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  // Firefox terminates the worker 30 s after its last event and cuts any body it is still
  // relaying, so long-lived API responses must reach the page without the worker in between.
  test.each([
    ['the NDJSON Hof walk', '/api/confidential/billing/populate-subevents', 'POST'],
    ['the chat event stream', '/api/chat/sse', 'GET'],
    ['a Hof files zip download', '/api/hof-dashboard/000000000000000000000001/files', 'GET'],
    ['a document that is not marked for offline use', '/api/documents/file/plan.pdf', 'GET'],
    ['a Payload REST call from the admin panel', '/api/form-submissions', 'POST'],
    [
      'a submitted image waiting for its turn',
      '/api/trpc/upload.completeUserUpload?batch=1',
      'POST',
    ],
    // it redirects to the native app's own URL scheme, which Brave refuses to a worker's fetch
    ['the Cevi.DB login callback', '/api/auth/callback/cevi-db?code=abc&state=xyz', 'GET'],
    // it may hold what a guest reads through a link, which can be revoked at any time
    ['a concept page', '/konzepte/sicherheit', 'GET'],
    // Next.js redirects it to /api/users; answering it would cache that response.
    ['an API path with repeated slashes', '//api/users', 'GET'],
  ])('leaves %s to the browser', (_label, path, method) => {
    expect(dispatch(path, { method }).respondWith).not.toHaveBeenCalled();
  });

  // Next.js probes for connectivity with it; a cached answer would report the device online.
  test('leaves the router connectivity probe to the browser', () => {
    const probe = dispatch('/app/dashboard', { method: 'HEAD', headers: { RSC: '1' } });
    expect(probe.respondWith).not.toHaveBeenCalled();
  });

  test.each(['/konzepte-archiv', '/administration'])(
    'still answers a CMS page whose address only starts alike: %s',
    (path) => {
      expect(dispatch(path).respondWith).toHaveBeenCalledTimes(1);
    },
  );

  // the router would keep them in a cache that is never emptied, a new set with every release
  test.each(['/admin', '/admin/collections/forms', '/konzepte/sicherheit'])(
    'leaves the scripts of %s to the browser',
    (page) => {
      const script = dispatch('/_next/static/chunks/0abc.js', { referrer: `${ORIGIN}${page}` });
      expect(script.respondWith).not.toHaveBeenCalled();
    },
  );

  test.each(['/app/dashboard', '/konzepte-archiv', '/administration'])(
    'still answers the scripts of %s',
    (page) => {
      const script = dispatch('/_next/static/chunks/0abc.js', { referrer: `${ORIGIN}${page}` });
      expect(script.respondWith).toHaveBeenCalledTimes(1);
    },
  );

  test('still answers scripts in Safari before 17, which has no URL.canParse', () => {
    const canParse = Object.getOwnPropertyDescriptor(URL, 'canParse');
    if (canParse === undefined) throw new Error('This Node has no URL.canParse');
    Reflect.deleteProperty(URL, 'canParse');
    try {
      const script = dispatch('/_next/static/chunks/0abc.js', {
        referrer: `${ORIGIN}/app/dashboard`,
      });
      expect(script.respondWith).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(URL, 'canParse', canParse);
    }
  });

  test('still answers a script that names no page', () => {
    const script = dispatch('/_next/static/chunks/0abc.js', { referrer: '' });
    expect(script.respondWith).toHaveBeenCalledTimes(1);
  });

  test.each([
    ['tRPC, which falls back to the persisted query cache', '/api/trpc/getChatList'],
    ['auth, which keeps a session offline', '/api/auth/providers'],
  ])('still answers %s', (_label, path) => {
    expect(dispatch(path).respondWith).toHaveBeenCalledTimes(1);
  });
});
