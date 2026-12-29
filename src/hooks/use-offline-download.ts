'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
// eslint-disable-next-line import/no-restricted-paths
import { CACHE_NAMES, OFFLINE_ENABLED_FLAG, TIMEOUTS } from '@/features/service-worker/constants';
import { Cookie } from '@/types/types';
import { ServiceWorkerMessages } from '@/utils/service-worker-messages';
import { registerServiceWorker } from '@/utils/service-worker-utils';
import Cookies from 'js-cookie';

/** `checking` until the service worker runs, `sw-error` when it does not start. */
export type OfflineDownloadStatus =
  'idle' | 'checking' | 'downloading' | 'success' | 'error' | 'sw-error' | 'has-content';

/**
 * How long the service worker may take to start. On the first start it downloads the whole app
 * shell before it runs, which took 35 s at 1.5 Mbit/s.
 */
const WORKER_START_TIMEOUT_MS = 120_000;

export interface OfflineDownloadProgress {
  total: number;
  current: number;
}

export interface UseOfflineDownloadOptions {
  /**
   * Whether to automatically check for existing cached content on mount.
   * Useful in settings page to show "has-content" if already downloaded.
   */
  checkCacheOnMount?: boolean;
  /**
   * Whether to automatically check SW readiness on mount (for onboarding flow).
   */
  checkSwReadyOnMount?: boolean;
  /**
   * Callback when download completes successfully.
   */
  onSuccess?: () => void;
  /**
   * Optional async function to sync application data (tRPC cache, IndexedDB)
   * concurrently with the SW page prefetch. The download only reports "success"
   * once BOTH the SW prefetch and this function have completed. It has to end by itself, and
   * reject when data the user needs offline is missing.
   */
  dataSyncFn?: () => Promise<void>;
}

export interface UseOfflineDownloadResult {
  status: OfflineDownloadStatus;
  /** A finished download is on the device. It stays there while a later one runs or fails. */
  hasContent: boolean;
  progress: OfflineDownloadProgress;
  startDownload: () => void;
  deleteContent: () => Promise<void>;
}

/**
 * The service worker's "download done" flag, the same signal onboarding uses. Counting cached
 * pages called a user who only browsed a few pages "downloaded", and turned a deleted download
 * back on after a handful of page loads.
 */
const isDownloadDone = async (): Promise<boolean> => {
  try {
    const statusCache = await caches.open(CACHE_NAMES.OFFLINE_STATUS);
    return (await statusCache.match(OFFLINE_ENABLED_FLAG)) !== undefined;
  } catch {
    // Cache API might not be available
    return false;
  }
};

/**
 * The service worker once it runs, or `undefined` when it does not start: the browser has none or
 * refuses it, its script or the app shell did not load, or it takes longer than
 * `WORKER_START_TIMEOUT_MS`.
 */
const runningWorker = async (): Promise<ServiceWorker | undefined> => {
  if (!('serviceWorker' in navigator)) return undefined;
  if (navigator.serviceWorker.controller) return navigator.serviceWorker.controller;

  const startedWorker = async (): Promise<ServiceWorker | undefined> => {
    // joins a registration that is under way, and is the one place that says when it failed
    const registration = await registerServiceWorker();
    if (registration === undefined) return undefined;
    // The browser drops a worker that could not load the app shell, and `ready` then never
    // settles. That may have happened by now: the registration is handed over after up to 15 s.
    const { installing, waiting, active } = registration;
    if (!installing && !waiting && !active) return undefined;
    const failedInstall = new Promise<ServiceWorker | undefined>((resolve) => {
      installing?.addEventListener('statechange', () => {
        if (installing.state === 'redundant') resolve(registration.active ?? undefined);
      });
    });
    const ready = navigator.serviceWorker.ready.then((started) => started.active ?? undefined);
    return Promise.race([ready, failedInstall]);
  };
  const tooLate = new Promise<undefined>((resolve) => setTimeout(resolve, WORKER_START_TIMEOUT_MS));
  return Promise.race([startedWorker(), tooLate]);
};

/** Lets the worker save the pages. Resolves to whether it did; false too when it goes silent. */
const savePages = (
  worker: ServiceWorker,
  onProgress: (progress: OfflineDownloadProgress) => void,
): Promise<boolean> =>
  new Promise((resolve) => {
    let silence: ReturnType<typeof setTimeout> | undefined;
    const finish = (isSaved: boolean): void => {
      clearTimeout(silence);
      navigator.serviceWorker.removeEventListener('message', handleMessage);
      resolve(isSaved);
    };
    // A worker the browser stopped reports neither an end nor a failure. Every progress report
    // starts the wait again.
    const expectWord = (): void => {
      clearTimeout(silence);
      silence = setTimeout(() => finish(false), TIMEOUTS.PROGRESS_STALL);
    };
    const handleMessage = (event: MessageEvent): void => {
      const data = event.data as { type?: string; payload?: unknown } | null;
      switch (data?.type) {
        case ServiceWorkerMessages.OFFLINE_DOWNLOAD_PROGRESS: {
          expectWord();
          onProgress(data.payload as OfflineDownloadProgress);
          break;
        }
        case ServiceWorkerMessages.OFFLINE_DOWNLOAD_COMPLETE: {
          finish(true);
          break;
        }
        case ServiceWorkerMessages.OFFLINE_DOWNLOAD_FAILED: {
          finish(false);
          break;
        }
        // No default
      }
    };
    navigator.serviceWorker.addEventListener('message', handleMessage);
    expectWord();
    worker.postMessage({
      type: ServiceWorkerMessages.START_OFFLINE_DOWNLOAD,
      // the language the reader chose, for the homepage to keep: not every worker can read cookies
      locale: Cookies.get(Cookie.LOCALE_COOKIE),
    });
  });

/**
 * Saves the pages and the data side by side. The worker records the download as done once it has
 * the pages, also when this page is gone by then; without the data that is taken back.
 * Outside the hook, so it finishes when the user moves on to another screen meanwhile.
 */
const download = async (
  worker: ServiceWorker,
  dataSyncFunction: (() => Promise<void>) | undefined,
  onProgress: (progress: OfflineDownloadProgress) => void,
): Promise<boolean> => {
  const saveData = async (): Promise<boolean> => {
    try {
      await dataSyncFunction?.();
      return true;
    } catch (error) {
      console.warn('[OfflineDownload] Data sync failed:', error);
      return false;
    }
  };
  const hadDownload = await isDownloadDone();
  // both to their end, so a retry never runs beside the rest of a failed download
  const [pagesSaved, dataSaved] = await Promise.all([savePages(worker, onProgress), saveData()]);
  if (!dataSaved && !hadDownload) {
    await caches
      .open(CACHE_NAMES.OFFLINE_STATUS)
      .then((statusCache) => statusCache.delete(OFFLINE_ENABLED_FLAG))
      .catch(console.warn);
  }
  return pagesSaved && dataSaved;
};

export const useOfflineDownload = (
  options: UseOfflineDownloadOptions = {},
): UseOfflineDownloadResult => {
  const { checkCacheOnMount = false, checkSwReadyOnMount = false, onSuccess, dataSyncFn } = options;

  const [status, setStatus] = useState<OfflineDownloadStatus>(
    checkSwReadyOnMount ? 'checking' : 'idle',
  );
  const [hasContent, setHasContent] = useState(false);
  const [progress, setProgress] = useState<OfflineDownloadProgress>({ total: 0, current: 0 });

  // Use ref to avoid stale closures
  const onSuccessReference = useRef(onSuccess);
  // eslint-disable-next-line react-hooks/refs
  onSuccessReference.current = onSuccess;

  // Track whether both halves of the download have completed
  const dataSyncFunctionReference = useRef(dataSyncFn);
  // eslint-disable-next-line react-hooks/refs
  dataSyncFunctionReference.current = dataSyncFn;

  // Check for existing cached content (settings page use case)
  useEffect(() => {
    if (!checkCacheOnMount) return;

    void isDownloadDone().then((isDone) => {
      if (!isDone) return;
      setStatus('has-content');
      setHasContent(true);
    });
  }, [checkCacheOnMount]);

  // Offer the download as soon as the worker that runs it is there (onboarding use case)
  useEffect(() => {
    if (!checkSwReadyOnMount) return;

    let isMounted = true;
    const checkWorker = async (): Promise<void> => {
      const worker = await runningWorker();
      const isDone = worker !== undefined && (await isDownloadDone());
      if (!isMounted) return;
      if (isDone) {
        setStatus('has-content');
        setHasContent(true);
        onSuccessReference.current?.();
      } else {
        setStatus(worker === undefined ? 'sw-error' : 'idle');
      }
    };
    void checkWorker();

    return (): void => {
      isMounted = false;
    };
  }, [checkSwReadyOnMount]);

  const startDownload = useCallback((): void => {
    const run = async (): Promise<void> => {
      setProgress({ total: 0, current: 0 });
      setStatus('downloading');
      const worker = await runningWorker();
      if (worker === undefined) {
        console.warn('Service Worker not ready');
        setStatus('sw-error');
        const { default: posthog } = await import('posthog-js');
        posthog.capture('offline_download_sw_error', {
          error: 'Service Worker not ready',
          hasServiceWorker: 'serviceWorker' in navigator,
        });
        return;
      }

      const isSaved = await download(worker, dataSyncFunctionReference.current, setProgress);
      // an earlier download stays when this one failed
      setHasContent(isSaved || (await isDownloadDone()));
      setStatus(isSaved ? 'success' : 'error');
      if (isSaved) onSuccessReference.current?.();
    };
    void run();
  }, []);

  const deleteContent = useCallback(async (): Promise<void> => {
    const cacheNamesToDelete = [
      CACHE_NAMES.PAGES,
      CACHE_NAMES.MAP_TILES,
      CACHE_NAMES.MAP_TILES_BROWSED,
      CACHE_NAMES.OFFLINE_ASSETS,
      CACHE_NAMES.OFFLINE_FILES,
      CACHE_NAMES.RSC,
      // Holds the "download done" flag. Left behind, the app still reported the content as
      // downloaded, and every service worker update downloaded all of it again.
      CACHE_NAMES.OFFLINE_STATUS,
    ];
    for (const name of cacheNamesToDelete) {
      try {
        await caches.delete(name);
      } catch (error) {
        console.warn(`Failed to delete cache ${name}`, error);
      }
    }
    setStatus('idle');
    setHasContent(false);
  }, []);

  return {
    status,
    hasContent,
    progress,
    startDownload,
    deleteContent,
  };
};
