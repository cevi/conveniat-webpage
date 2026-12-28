/**
 * @jest-environment jsdom
 */
import { useOfflineDownload } from '@/hooks/use-offline-download';
import { useServiceWorkerMessage } from '@/hooks/use-service-worker-message';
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

/** Hands the page a message of the worker, to the listener of the last render. */
const sendFromWorker = (type: string, payload?: unknown): void => {
  const calls = jest.mocked(useServiceWorkerMessage).mock.calls as unknown as [
    string,
    (payload: unknown) => void,
  ][];
  calls.findLast(([listenedType]) => listenedType === type)?.[1](payload);
};

describe('a download that does not get through', () => {
  const originalServiceWorker = navigator.serviceWorker;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.mocked(useServiceWorkerMessage).mockClear();
    Object.defineProperty(navigator, 'serviceWorker', {
      value: { controller: { postMessage: jest.fn() } },
      configurable: true,
    });
  });

  afterEach(() => {
    jest.useRealTimers();
    Object.defineProperty(navigator, 'serviceWorker', {
      value: originalServiceWorker,
      configurable: true,
    });
  });

  it('ends as an error when nothing moves for longer than the worker tries, and can be started again', () => {
    const { result } = renderHook(() => useOfflineDownload());
    act(() => result.current.startDownload());

    act(() => jest.advanceTimersByTime(60_000));
    act(() => sendFromWorker('OFFLINE_DOWNLOAD_PROGRESS', { total: 10, current: 1 }));
    act(() => jest.advanceTimersByTime(60_000));
    expect(result.current.status).toBe('downloading');

    act(() => jest.advanceTimersByTime(5000));
    expect(result.current.status).toBe('error');

    act(() => result.current.startDownload());
    expect(result.current.status).toBe('downloading');
  });

  it('says so when the worker could not store everything', () => {
    const onSuccess = jest.fn();
    const { result } = renderHook(() => useOfflineDownload({ onSuccess }));
    act(() => result.current.startDownload());

    act(() => sendFromWorker('OFFLINE_DOWNLOAD_FAILED'));

    expect(result.current.status).toBe('error');
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('still has the earlier download when an update fails', () => {
    const { result } = renderHook(() => useOfflineDownload());
    act(() => result.current.startDownload());
    act(() => sendFromWorker('OFFLINE_DOWNLOAD_COMPLETE'));
    expect(result.current.hasContent).toBe(true);

    act(() => result.current.startDownload());
    act(() => sendFromWorker('OFFLINE_DOWNLOAD_FAILED'));

    expect(result.current.status).toBe('error');
    expect(result.current.hasContent).toBe(true);
  });
});
