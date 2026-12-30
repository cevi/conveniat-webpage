'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
// eslint-disable-next-line import/no-restricted-paths
import { CACHE_NAMES, OFFLINE_ENABLED_FLAG, TIMEOUTS } from '@/features/service-worker/constants';
import { useServiceWorkerMessage } from '@/hooks/use-service-worker-message';
import { useServiceWorkerStatus } from '@/hooks/use-service-worker-status';
import { Cookie } from '@/types/types';
import { ServiceWorkerMessages } from '@/utils/service-worker-messages';
import Cookies from 'js-cookie';

export type OfflineDownloadStatus =
  'idle' | 'checking' | 'downloading' | 'success' | 'error' | 'sw-error' | 'has-content';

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
export const isDownloadDone = async (): Promise<boolean> => {
  try {
    const statusCache = await caches.open(CACHE_NAMES.OFFLINE_STATUS);
    return (await statusCache.match(OFFLINE_ENABLED_FLAG)) !== undefined;
  } catch {
    // Cache API might not be available
    return false;
  }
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

  useServiceWorkerMessage<{ ready: boolean }>(
    ServiceWorkerMessages.CHECK_OFFLINE_READY,
    (payload) => {
      if (payload.ready) {
        setStatus('has-content');
        setHasContent(true);
        onSuccessReference.current?.();
      } else {
        setStatus('idle');
      }
    },
  );

  // Use shared hook for readiness check
  const { isReady: swReady, error: swError } = useServiceWorkerStatus(2000);

  // Sync shared hook state to local status
  useEffect(() => {
    if (!checkSwReadyOnMount || status !== 'checking') return;

    if (swError) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStatus('sw-error');
      return;
    }

    let timer: NodeJS.Timeout | undefined;

    const controller =
      typeof navigator !== 'undefined' && 'serviceWorker' in navigator
        ? (navigator.serviceWorker.controller ?? undefined)
        : undefined;

    if (controller) {
      controller.postMessage({
        type: ServiceWorkerMessages.CHECK_OFFLINE_READY,
      });

      timer = setTimeout(() => {
        setStatus((previous) => (previous === 'checking' ? 'sw-error' : previous));
      }, 1000);
    } else if (swReady) {
      // Ready but no controller -> claims issue or hard refresh needed
      setStatus('sw-error');
    }

    return (): void => {
      if (timer) clearTimeout(timer);
    };
  }, [checkSwReadyOnMount, status, swReady, swError]);

  const startDownload = useCallback((): void => {
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      setProgress({ total: 0, current: 0 });
      setStatus('downloading');
      void download(
        navigator.serviceWorker.controller,
        dataSyncFunctionReference.current,
        setProgress,
      ).then(async (isSaved) => {
        // an earlier download stays when this one failed
        setHasContent(isSaved || (await isDownloadDone()));
        setStatus(isSaved ? 'success' : 'error');
        if (isSaved) onSuccessReference.current?.();
      });
    } else {
      console.warn('Service Worker not ready');

      setStatus('sw-error');

      // Log error to PostHog
      void import('posthog-js').then((posthogModule) => {
        posthogModule.default.capture('offline_download_sw_error', {
          error: 'Service Worker not ready',
          hasServiceWorker: 'serviceWorker' in navigator,
          hasController: 'serviceWorker' in navigator && !!navigator.serviceWorker.controller,
        });
      });
    }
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
