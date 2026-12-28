'use client';

import {
  CACHE_NAMES,
  OFFLINE_ENABLED_FLAG,
  OFFLINE_PAGES_SAVED_FLAG,
} from '@/features/service-worker/constants'; // eslint-disable-line import/no-restricted-paths
import { useServiceWorkerMessage } from '@/hooks/use-service-worker-message';
import { useServiceWorkerStatus } from '@/hooks/use-service-worker-status';
import { Cookie } from '@/types/types';
import { ServiceWorkerMessages } from '@/utils/service-worker-messages';
import Cookies from 'js-cookie';
import { useCallback, useEffect, useRef, useState } from 'react';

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
  progress: OfflineDownloadProgress;
  /** With the status `error`: whether an earlier download is still there and works offline. */
  hasEarlierDownload: boolean;
  startDownload: () => void;
  deleteContent: () => Promise<void>;
}

/**
 * How long the worker may say nothing during a download before it counts as dead. It speaks up
 * every `TIMEOUTS.DOWNLOAD_SIGN_OF_LIFE`, but browsers stop a worker whenever they like.
 */
const WORKER_SILENCE_MS = 30_000;

/**
 * The same for a worker of an earlier release, which speaks up only when a page is done with all
 * its files. With every retry of both, one page takes it up to about 160 s.
 */
const EARLIER_WORKER_SILENCE_MS = 180_000;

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

/** Lets the worker save the pages. Resolves to whether it did; false too when it goes silent. */
const savePages = (
  worker: ServiceWorker,
  onProgress: (progress: OfflineDownloadProgress) => void,
): Promise<boolean> =>
  new Promise((resolve) => {
    let silence: ReturnType<typeof setTimeout> | undefined;
    let silenceLimit = EARLIER_WORKER_SILENCE_MS;
    const finish = (saved: boolean): void => {
      clearTimeout(silence);
      navigator.serviceWorker.removeEventListener('message', handleMessage);
      resolve(saved);
    };
    const expectWord = (): void => {
      clearTimeout(silence);
      silence = setTimeout(() => finish(false), silenceLimit);
    };
    const handleMessage = (event: MessageEvent): void => {
      const data = event.data as { type?: string; payload?: unknown } | null;
      if (data?.type === ServiceWorkerMessages.OFFLINE_DOWNLOAD_PROGRESS) {
        const { total, current, givesSignsOfLife } = data.payload as OfflineDownloadProgress & {
          givesSignsOfLife?: boolean;
        };
        if (givesSignsOfLife === true) silenceLimit = WORKER_SILENCE_MS;
        expectWord();
        onProgress({ total, current });
      } else if (data?.type === ServiceWorkerMessages.OFFLINE_DOWNLOAD_COMPLETE) {
        // a worker from before `saved` sends no payload
        finish((data.payload as { saved?: boolean } | undefined)?.saved !== false);
      }
    };
    navigator.serviceWorker.addEventListener('message', handleMessage);
    expectWord();
    worker.postMessage({
      type: ServiceWorkerMessages.START_OFFLINE_DOWNLOAD,
      // the language the reader chose, for the homepage to keep: not every worker can read cookies
      locale: Cookies.get(Cookie.LOCALE_COOKIE),
      savesData: true,
    });
  });

/**
 * Saves the pages and the data side by side and records the download as done once both are there.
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
  try {
    const statusCache = await caches.open(CACHE_NAMES.OFFLINE_STATUS);
    if (!pagesSaved || !dataSaved) {
      // an earlier worker sets the flag without waiting for the data
      if (!hadDownload) await statusCache.delete(OFFLINE_ENABLED_FLAG);
      return false;
    }
    // a logout in another tab deletes the pages while the data is still loading; an earlier worker
    // sets the "download done" flag itself instead of this one
    const hasPages =
      (await statusCache.match(OFFLINE_PAGES_SAVED_FLAG)) ??
      (await statusCache.match(OFFLINE_ENABLED_FLAG));
    if (hasPages === undefined) return false;
    await statusCache.put(OFFLINE_ENABLED_FLAG, new Response('true'));
    return true;
  } catch (error) {
    console.warn('[OfflineDownload] Could not record the download as done:', error);
    return false;
  }
};

export const useOfflineDownload = (
  options: UseOfflineDownloadOptions = {},
): UseOfflineDownloadResult => {
  const { checkCacheOnMount = false, checkSwReadyOnMount = false, onSuccess, dataSyncFn } = options;

  const [status, setStatus] = useState<OfflineDownloadStatus>(
    checkSwReadyOnMount ? 'checking' : 'idle',
  );
  const [progress, setProgress] = useState<OfflineDownloadProgress>({ total: 0, current: 0 });
  const [hasEarlierDownload, setHasEarlierDownload] = useState(false);

  // Use ref to avoid stale closures
  const onSuccessReference = useRef(onSuccess);
  // eslint-disable-next-line react-hooks/refs
  onSuccessReference.current = onSuccess;

  const dataSyncFunctionReference = useRef(dataSyncFn);
  // eslint-disable-next-line react-hooks/refs
  dataSyncFunctionReference.current = dataSyncFn;

  // Check for existing cached content (settings page use case)
  useEffect(() => {
    if (!checkCacheOnMount) return;

    void isDownloadDone().then((isDone) => {
      if (isDone) setStatus('has-content');
    });
  }, [checkCacheOnMount]);

  useServiceWorkerMessage<{ ready: boolean }>(
    ServiceWorkerMessages.CHECK_OFFLINE_READY,
    (payload) => {
      if (payload.ready) {
        setStatus('has-content');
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
        if (isSaved) {
          setStatus('success');
          onSuccessReference.current?.();
          return;
        }
        setHasEarlierDownload(await isDownloadDone());
        setStatus('error');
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
      CACHE_NAMES.OFFLINE_ASSETS,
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
  }, []);

  return {
    status,
    progress,
    hasEarlierDownload,
    startDownload,
    deleteContent,
  };
};
