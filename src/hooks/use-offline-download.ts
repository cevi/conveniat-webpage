'use client';

import {
  CACHE_NAMES,
  cacheNamesOfAllBuilds,
  OFFLINE_ENABLED_FLAG,
  TIMEOUTS,
} from '@/features/service-worker/constants'; // eslint-disable-line import/no-restricted-paths
import { usePreference } from '@/hooks/use-preference';
import { readPreference, writePreference } from '@/lib/preferences';
import { PERSISTER_THROTTLE_MS } from '@/trpc/query-persistence';
import { Cookie } from '@/types/types';
import { ServiceWorkerMessages } from '@/utils/service-worker-messages';
import { registerServiceWorker } from '@/utils/service-worker-utils';
import Cookies from 'js-cookie';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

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
  /** A download the user started is not finished. It goes on by itself, see `resumeOfflineDownload`. */
  isUnfinished: boolean;
  progress: OfflineDownloadProgress;
  startDownload: () => void;
  /** Ends a download that was started, so that it does not go on by itself. */
  forgetDownload: () => void;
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
  isInBackground: boolean,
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
      isInBackground,
    });
  });

/**
 * Saves the pages and the data side by side. The worker records the download as done once it has
 * the pages, also when this page is gone by then; without the data that is taken back.
 */
const savePagesAndData = async (
  worker: ServiceWorker,
  dataSyncFunction: (() => Promise<void>) | undefined,
  onProgress: (progress: OfflineDownloadProgress) => void,
  isInBackground: boolean,
): Promise<boolean> => {
  const saveData = async (): Promise<boolean> => {
    if (dataSyncFunction === undefined) return true;
    try {
      await dataSyncFunction();
      // it is on the phone only once the persister has written it
      await new Promise((resolve) => setTimeout(resolve, PERSISTER_THROTTLE_MS + 200));
      // a connection lost on the way leaves gaps
      return navigator.onLine;
    } catch (error) {
      console.warn('[OfflineDownload] Data sync failed:', error);
      return false;
    }
  };
  const hadDownload = await isDownloadDone();
  // an update of a finished download that fails leaves the earlier one, nothing has to go on
  if (!hadDownload) writePreference('offline-data-sync-pending', true);
  // both to their end, so a retry never runs beside the rest of a failed download
  const [pagesSaved, dataSaved] = await Promise.all([
    // pages that are there already are no reason to load them again when only the data is missing
    (isInBackground && hadDownload) || savePages(worker, onProgress, isInBackground),
    saveData(),
  ]);
  if (!dataSaved && !hadDownload) {
    await caches
      .open(CACHE_NAMES.OFFLINE_STATUS)
      .then((statusCache) => statusCache.delete(OFFLINE_ENABLED_FLAG))
      .catch(console.warn);
  }
  const isSaved = pagesSaved && dataSaved;
  if (isSaved) writePreference('offline-data-sync-pending', false);
  return isSaved;
};

/**
 * The download this page runs. Outside the hook, so it finishes when the user moves on to another
 * screen meanwhile, and the settings show it when they come back.
 */
let running: { result: Promise<boolean>; progress: OfflineDownloadProgress } | undefined;
const runningListeners = new Set<() => void>();

const setRunning = (next: typeof running): void => {
  running = next;
  for (const listener of runningListeners) listener();
};
const subscribeToRunning = (listener: () => void): (() => void) => {
  runningListeners.add(listener);
  return (): void => void runningListeners.delete(listener);
};

/** Starts the download, or joins the one that runs. Resolves to whether everything is there. */
const download = (
  worker: ServiceWorker,
  dataSyncFunction: (() => Promise<void>) | undefined,
  isInBackground: boolean,
): Promise<boolean> => {
  if (running !== undefined) return running.result;
  const result = savePagesAndData(
    worker,
    dataSyncFunction,
    (progress) => setRunning({ result, progress }),
    isInBackground,
  ).finally(() => setRunning(undefined));
  setRunning({ result, progress: { total: 0, current: 0 } });
  return result;
};

/**
 * Goes on with a download the user started and that is not finished: the app was closed or the
 * connection was lost. Does nothing without one, so it never starts a download nobody asked for.
 *
 * @param dataSyncFunction see `dataSyncFn` in `UseOfflineDownloadOptions`
 */
export const resumeOfflineDownload = (dataSyncFunction: () => Promise<void>): void => {
  if (!readPreference('offline-data-sync-pending')) return;
  if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller) return;
  void download(navigator.serviceWorker.controller, dataSyncFunction, true);
};

/** Ends whatever still downloads. The worker may be at it for a page that is gone. */
const stopDownload = (): void => {
  writePreference('offline-data-sync-pending', false);
  navigator.serviceWorker.controller?.postMessage({
    type: ServiceWorkerMessages.CANCEL_OFFLINE_DOWNLOAD,
  });
};

const forgetDownload = (): void => {
  if (readPreference('offline-data-sync-pending')) stopDownload();
};

export const useOfflineDownload = (
  options: UseOfflineDownloadOptions = {},
): UseOfflineDownloadResult => {
  const { checkCacheOnMount = false, checkSwReadyOnMount = false, onSuccess, dataSyncFn } = options;

  const [status, setStatus] = useState<OfflineDownloadStatus>(
    checkSwReadyOnMount ? 'checking' : 'idle',
  );
  const [hasContent, setHasContent] = useState(false);
  const isUnfinished = usePreference('offline-data-sync-pending');
  const runningProgress = useSyncExternalStore(
    subscribeToRunning,
    () => running?.progress,
    () => undefined as OfflineDownloadProgress | undefined,
  );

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
    if (!checkCacheOnMount || isUnfinished) return;

    void isDownloadDone().then((isDone) => {
      if (!isDone) return;
      setStatus('has-content');
      setHasContent(true);
    });
  }, [checkCacheOnMount, isUnfinished]);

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

      const isSaved = await download(worker, dataSyncFunctionReference.current, false);
      // an earlier download stays when this one failed
      const isUnfinishedStill = readPreference('offline-data-sync-pending');
      setHasContent(isSaved || (!isUnfinishedStill && (await isDownloadDone())));
      setStatus(isSaved ? 'success' : 'error');
      if (isSaved) onSuccessReference.current?.();
    };
    void run();
  }, []);

  const deleteContent = useCallback(async (): Promise<void> => {
    if ('serviceWorker' in navigator) stopDownload();
    const cacheNamesToDelete = [
      ...(await cacheNamesOfAllBuilds('PAGES')),
      ...(await cacheNamesOfAllBuilds('RSC')),
      CACHE_NAMES.MAP_TILES,
      CACHE_NAMES.MAP_TILES_BROWSED,
      CACHE_NAMES.OFFLINE_ASSETS,
      CACHE_NAMES.OFFLINE_FILES,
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
    status: runningProgress === undefined ? status : 'downloading',
    hasContent,
    isUnfinished,
    progress: runningProgress ?? { total: 0, current: 0 },
    startDownload,
    forgetDownload,
    deleteContent,
  };
};
