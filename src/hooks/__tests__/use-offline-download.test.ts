/**
 * @jest-environment jsdom
 */
import { useOfflineDownload } from '@/hooks/use-offline-download';
import { act, renderHook, waitFor } from '@testing-library/react';

jest.mock('@/hooks/use-service-worker-status', () => ({
  useServiceWorkerStatus: (): object => ({ isReady: true, registration: undefined }),
}));
jest.mock('@/hooks/use-service-worker-message', () => ({
  useServiceWorkerMessage: jest.fn(),
}));

describe('deleting the offline content', () => {
  const originalCaches = globalThis.caches;

  afterEach(() => {
    globalThis.caches = originalCaches;
  });

  // The cache names the service worker uses, spelled out: src/hooks may not import from the
  // service worker feature.
  const PAGES = 'pages-cache-v1';
  const OFFLINE_STATUS = 'offline-status-cache-v1';

  it('no longer reports the content as downloaded', async () => {
    const existing = new Set<string>([PAGES, OFFLINE_STATUS]);
    globalThis.caches = {
      delete: (name: string) => Promise.resolve(existing.delete(name)),
    } as unknown as CacheStorage;
    const { result } = renderHook(() => useOfflineDownload());

    await act(() => result.current.deleteContent());

    // the service worker reads the "download done" flag from this cache
    expect(existing.has(OFFLINE_STATUS)).toBe(false);
    expect(existing.has(PAGES)).toBe(false);
  });
});

describe('the downloaded status on the settings page', () => {
  const originalCaches = globalThis.caches;

  afterEach(() => {
    globalThis.caches = originalCaches;
  });

  beforeEach(() => {
    globalThis.history.pushState({}, '', '/app/settings');
  });

  /**
   * A cache storage with `pages` cached pages and, optionally, the "download done" flag the
   * service worker writes. A key resolves against the caller's URL like in the real Cache API, so
   * the page's lookups resolve against `/app/settings`. Returns the lookups made.
   */
  const cachesWith = ({
    pages,
    downloadDone,
  }: {
    pages: number;
    downloadDone: boolean;
  }): jest.Mock<Promise<object | undefined>> => {
    // where the worker has always stored it, so the downloads users already made still count
    const flagUrl = new URL('/offline-enabled', globalThis.location.origin).href;
    const match = jest.fn((name: string, key: string) =>
      Promise.resolve(
        // any stored entry; jsdom has no Response
        name === 'offline-status-cache-v1' &&
          new URL(key, globalThis.location.href).href === flagUrl &&
          downloadDone
          ? { ok: true }
          : undefined,
      ),
    );
    globalThis.caches = {
      open: (name: string) =>
        Promise.resolve({
          keys: () =>
            Promise.resolve(
              name === 'pages-cache-v1'
                ? Array.from({ length: pages }, (_, index) => ({ url: `/page-${index}` }))
                : [],
            ),
          match: (key: string) => match(name, key),
        }),
    } as unknown as CacheStorage;
    return match;
  };

  it('does not call a user who only browsed some pages downloaded', async () => {
    const match = cachesWith({ pages: 12, downloadDone: false });
    const { result } = renderHook(() => useOfflineDownload({ checkCacheOnMount: true }));

    await waitFor(() => {
      expect(match).toHaveBeenCalledWith('offline-status-cache-v1', expect.any(String));
    });
    await act(() => Promise.all(match.mock.results.map((call) => call.value as Promise<unknown>)));

    expect(result.current.status).not.toBe('has-content');
  });

  it('shows the download as done once the service worker finished it', async () => {
    cachesWith({ pages: 3, downloadDone: true });
    const { result } = renderHook(() => useOfflineDownload({ checkCacheOnMount: true }));

    await waitFor(() => {
      expect(result.current.status).toBe('has-content');
    });
  });
});

describe('a download that did not work', () => {
  const original = { caches: globalThis.caches, Response: globalThis.Response };
  const DONE = 'offline-status-cache-v1 /offline-enabled';
  const PAGES_SAVED = 'offline-status-cache-v1 /offline-pages-saved';
  let stored: Set<string>;
  /** What the worker does with a request to download; `say` sends the page a message. */
  let onDownload: (say: (message: object) => void) => void;

  const completes =
    (payload?: { saved: boolean }): typeof onDownload =>
    (say) => {
      if (payload?.saved === true) stored.add(PAGES_SAVED);
      say({ type: 'OFFLINE_DOWNLOAD_COMPLETE', payload });
    };

  beforeEach(() => {
    stored = new Set();
    // jsdom has none, and the flag is one
    globalThis.Response = class {} as unknown as typeof Response;
    globalThis.caches = {
      open: (name: string) =>
        Promise.resolve({
          match: (key: string) =>
            Promise.resolve(stored.has(`${name} ${key}`) ? { ok: true } : undefined),
          put: (key: string) => {
            stored.add(`${name} ${key}`);
            return Promise.resolve();
          },
          delete: (key: string) => Promise.resolve(stored.delete(`${name} ${key}`)),
        }),
    } as unknown as CacheStorage;
    const serviceWorker = new EventTarget();
    Object.assign(serviceWorker, {
      controller: {
        postMessage: (): void =>
          onDownload((data) => serviceWorker.dispatchEvent(new MessageEvent('message', { data }))),
      },
    });
    Object.defineProperty(navigator, 'serviceWorker', { value: serviceWorker, configurable: true });
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    Reflect.deleteProperty(navigator, 'serviceWorker');
    globalThis.caches = original.caches;
    globalThis.Response = original.Response;
  });

  it('is an error when the pages are missing, and a retry can still succeed', async () => {
    const onSuccess = jest.fn();
    const { result } = renderHook(() => useOfflineDownload({ onSuccess }));

    onDownload = completes({ saved: false });
    act(() => result.current.startDownload());
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(stored).not.toContain(DONE);
    expect(result.current.hasEarlierDownload).toBe(false);
    expect(onSuccess).not.toHaveBeenCalled();

    onDownload = completes({ saved: true });
    act(() => result.current.startDownload());
    await waitFor(() => expect(result.current.status).toBe('success'));
    expect(stored).toContain(DONE);
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it('is an error when only the data is missing', async () => {
    onDownload = completes({ saved: true });
    const { result } = renderHook(() =>
      useOfflineDownload({ dataSyncFn: () => Promise.reject(new Error('Failed to fetch')) }),
    );

    act(() => result.current.startDownload());

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(stored).not.toContain(DONE);
  });

  it('leaves an earlier download in place', async () => {
    stored.add(DONE);
    onDownload = completes({ saved: false });
    const { result } = renderHook(() => useOfflineDownload({ checkCacheOnMount: true }));
    await waitFor(() => expect(result.current.status).toBe('has-content'));

    act(() => result.current.startDownload());

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.hasEarlierDownload).toBe(true);
    expect(stored).toContain(DONE);
  });

  it('ends when the worker says nothing, but not while it still does', async () => {
    jest.useFakeTimers();
    let say: ((message: object) => void) | undefined;
    onDownload = (answer): void => {
      say = answer;
    };
    const { result } = renderHook(() => useOfflineDownload());
    act(() => result.current.startDownload());

    for (let count = 0; count < 12; count++) {
      await act(() => jest.advanceTimersByTimeAsync(10_000));
      act(() =>
        say?.({
          type: 'OFFLINE_DOWNLOAD_PROGRESS',
          payload: { total: 9, current: 1, givesSignsOfLife: true },
        }),
      );
    }
    expect(result.current.status).toBe('downloading');

    await act(() => jest.advanceTimersByTimeAsync(60_000));
    expect(result.current.status).toBe('error');
  });

  it('understands a worker of the release before, which only says that it is done', async () => {
    onDownload = (say): void => {
      stored.add(DONE);
      completes()(say);
    };
    const { result } = renderHook(() => useOfflineDownload());

    act(() => result.current.startDownload());

    await waitFor(() => expect(result.current.status).toBe('success'));
  });

  it('takes back what that worker recorded when the data is missing', async () => {
    onDownload = (say): void => {
      stored.add(DONE);
      completes()(say);
    };
    const { result } = renderHook(() =>
      useOfflineDownload({ dataSyncFn: () => Promise.reject(new Error('Failed to fetch')) }),
    );

    act(() => result.current.startDownload());

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.hasEarlierDownload).toBe(false);
    expect(stored).not.toContain(DONE);
  });

  it('gives a worker of the release before time for a slow page, but not forever', async () => {
    jest.useFakeTimers();
    onDownload = (say): void =>
      say({ type: 'OFFLINE_DOWNLOAD_PROGRESS', payload: { total: 9, current: 1 } });
    const { result } = renderHook(() => useOfflineDownload());
    act(() => result.current.startDownload());

    await act(() => jest.advanceTimersByTimeAsync(160_000));
    expect(result.current.status).toBe('downloading');

    await act(() => jest.advanceTimersByTimeAsync(60_000));
    expect(result.current.status).toBe('error');
  });

  it('is not recorded as done when a logout deleted the pages meanwhile', async () => {
    onDownload = completes({ saved: true });
    let finishData: (() => void) | undefined;
    const { result } = renderHook(() =>
      useOfflineDownload({ dataSyncFn: () => new Promise((resolve) => (finishData = resolve)) }),
    );
    act(() => result.current.startDownload());
    await waitFor(() => expect(stored).toContain(PAGES_SAVED));

    stored.clear();
    act(() => finishData?.());

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(stored).not.toContain(DONE);
  });
});
