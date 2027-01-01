/**
 * @jest-environment jsdom
 */
import { useOfflineDownload } from '@/hooks/use-offline-download';
import { readPreference, writePreference } from '@/lib/preferences';
import { registerServiceWorker } from '@/utils/service-worker-utils';
import { act, renderHook, waitFor } from '@testing-library/react';

// jsdom has no service worker; the worker of these tests is the page's controller
jest.mock('@/utils/service-worker-utils', () => ({ registerServiceWorker: jest.fn() }));

describe('deleting the offline content', () => {
  const originalCaches = globalThis.caches;

  afterEach(() => {
    globalThis.caches = originalCaches;
  });

  // The cache names the service worker uses, spelled out: src/hooks may not import from the
  // service worker feature.
  const PAGES = ['pages-cache-1_64_0-aaaaaaaa', 'pages-cache-1_65_0-bbbbbbbb'];
  const OFFLINE_STATUS = 'offline-status-cache-v1';
  const OFFLINE_FILES = 'offline-files-cache-v1';

  it('no longer reports the content as downloaded', async () => {
    const existing = new Set<string>([...PAGES, OFFLINE_STATUS, OFFLINE_FILES]);
    globalThis.caches = {
      keys: () => Promise.resolve([...existing]),
      delete: (name: string) => Promise.resolve(existing.delete(name)),
    } as unknown as CacheStorage;
    const { result } = renderHook(() => useOfflineDownload());

    await act(() => result.current.deleteContent());

    // the service worker reads the "download done" flag from this cache
    expect(existing.has(OFFLINE_STATUS)).toBe(false);
    // those of a worker that is still installing included
    for (const pages of PAGES) expect(existing.has(pages)).toBe(false);
    expect(existing.has(OFFLINE_FILES)).toBe(false);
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
              name.startsWith('pages-cache-')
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

/** Whether the next start of the app goes on with the download. */
const goesOn = (): boolean => readPreference('offline-data-sync-pending');

/** A worker that could not save every page. */
const fails = (say: (message: object) => void): void => say({ type: 'OFFLINE_DOWNLOAD_FAILED' });

describe('a download that did not work', () => {
  const original = { caches: globalThis.caches, Response: globalThis.Response };
  const DONE = 'offline-status-cache-v1 /offline-enabled';
  let stored: Set<string>;
  /** What the worker does with a request to download; `say` sends the page a message. */
  let onDownload: (say: (message: object) => void) => void;
  /** The types of the messages the worker got. */
  let sent: string[];

  /** The worker records the pages as done before it says so, also when the page is gone. */
  const completes: typeof onDownload = (say) => {
    stored.add(DONE);
    say({ type: 'OFFLINE_DOWNLOAD_COMPLETE' });
  };

  beforeEach(() => {
    stored = new Set();
    sent = [];
    writePreference('offline-data-sync-pending', false);
    // jsdom has none, and the flag is one
    globalThis.Response = class {} as unknown as typeof Response;
    globalThis.caches = {
      keys: () => Promise.resolve([]),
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
      delete: (name: string) => {
        for (const entry of stored) if (entry.startsWith(`${name} `)) stored.delete(entry);
        return Promise.resolve(true);
      },
    } as unknown as CacheStorage;
    const serviceWorker = new EventTarget();
    Object.assign(serviceWorker, {
      controller: {
        postMessage: ({ type }: { type: string }): void => {
          sent.push(type);
          if (type !== 'START_OFFLINE_DOWNLOAD') return;
          onDownload((data) => serviceWorker.dispatchEvent(new MessageEvent('message', { data })));
        },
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

    onDownload = fails;
    act(() => result.current.startDownload());
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(stored).not.toContain(DONE);
    expect(result.current.hasContent).toBe(false);
    expect(goesOn()).toBe(true);
    expect(onSuccess).not.toHaveBeenCalled();

    onDownload = completes;
    act(() => result.current.startDownload());
    await waitFor(() => expect(result.current.status).toBe('success'));
    expect(stored).toContain(DONE);
    expect(goesOn()).toBe(false);
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it('is an error when only the data is missing', async () => {
    onDownload = completes;
    const { result } = renderHook(() =>
      useOfflineDownload({ dataSyncFn: () => Promise.reject(new Error('Failed to fetch')) }),
    );

    act(() => result.current.startDownload());

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(stored).not.toContain(DONE);
  });

  it('leaves an earlier download in place', async () => {
    stored.add(DONE);
    onDownload = fails;
    const { result } = renderHook(() => useOfflineDownload({ checkCacheOnMount: true }));
    await waitFor(() => expect(result.current.status).toBe('has-content'));

    act(() => result.current.startDownload());

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.hasContent).toBe(true);
    expect(stored).toContain(DONE);
    expect(goesOn()).toBe(false);
  });

  it('does not count as downloaded while the data is missing, though the pages are there', async () => {
    writePreference('offline-data-sync-pending', true);
    stored.add(DONE);
    const { result } = renderHook(() => useOfflineDownload({ checkCacheOnMount: true }));
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

    expect(result.current.hasContent).toBe(false);
    expect(result.current.isUnfinished).toBe(true);
  });

  it('never goes on by itself once the user deleted it', async () => {
    onDownload = fails;
    const { result } = renderHook(() => useOfflineDownload());
    act(() => result.current.startDownload());
    await waitFor(() => expect(result.current.status).toBe('error'));

    await act(() => result.current.deleteContent());

    expect(goesOn()).toBe(false);
    expect(result.current.isUnfinished).toBe(false);
    // the worker may still be at it
    expect(sent.at(-1)).toBe('CANCEL_OFFLINE_DOWNLOAD');
  });

  it('is shown on a screen opened while it runs', async () => {
    let say: ((message: object) => void) | undefined;
    onDownload = (answer): void => {
      say = answer;
    };
    const first = renderHook(() => useOfflineDownload());
    act(() => first.result.current.startDownload());
    await waitFor(() => expect(say).toBeDefined());
    first.unmount();

    const { result } = renderHook(() => useOfflineDownload({ checkCacheOnMount: true }));
    expect(result.current.status).toBe('downloading');

    act(() => completes(say as (message: object) => void));
    await waitFor(() => expect(result.current.status).toBe('has-content'));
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
          payload: { total: 9, current: 1 },
        }),
      );
    }
    expect(result.current.status).toBe('downloading');

    await act(() => jest.advanceTimersByTimeAsync(70_000));
    expect(result.current.status).toBe('error');
  });

  it('waits for a worker that is still starting', async () => {
    const container = navigator.serviceWorker as unknown as {
      controller: object | null;
      ready: Promise<object>;
    };
    const worker = container.controller;
    container.controller = null;
    let start: ((registration: object) => void) | undefined;
    container.ready = new Promise((resolve) => {
      start = resolve;
    });
    jest.mocked(registerServiceWorker).mockResolvedValue({
      installing: new EventTarget(),
    } as unknown as ServiceWorkerRegistration);
    onDownload = completes;
    const { result } = renderHook(() => useOfflineDownload());

    await act(async () => {
      result.current.startDownload();
      await Promise.resolve();
    });
    expect(result.current.status).toBe('downloading');

    start?.({ active: worker });
    await waitFor(() => expect(result.current.status).toBe('success'));
  });
});
