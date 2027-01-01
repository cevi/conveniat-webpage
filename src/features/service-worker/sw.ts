import {
  addAppModeClient,
  ensureAppModeInitialized,
  persistAppModeClients,
  pruneInactiveAppModeClients,
} from '@/features/service-worker/app-mode';
import { CACHE_NAMES } from '@/features/service-worker/constants';
import {
  answerBuildStatus,
  reportBuildStatus,
} from '@/features/service-worker/offline-support/build-skew-reporting';
import { createSerwist } from '@/features/service-worker/offline-support/caching';
import {
  forgetCachedSession,
  handleFetchEvent,
} from '@/features/service-worker/offline-support/fetch-handler';
import { registerMapOfflineSupport } from '@/features/service-worker/offline-support/map-viewer';
import { reportNetworkStatus } from '@/features/service-worker/offline-support/network-reachability';
import { asEnabledLocale } from '@/features/service-worker/offline-support/offline-fallback-page';
import { clearPersonalCaches } from '@/features/service-worker/offline-support/personal-caches';
import {
  cachePageAndScrape,
  cancelRunningDownload,
  completeDownloadOfRelease,
  isOfflineSupportEnabled,
  prefetchOfflinePages,
} from '@/features/service-worker/offline-support/prefetch';
import {
  adoptReleasePages,
  deleteDownloadedScripts,
  forgetPageAges,
  keepPreviousBuildFiles,
  loadReleasePages,
} from '@/features/service-worker/offline-support/release-pages';
import { keepSavedPagesInLanguage } from '@/features/service-worker/offline-support/saved-language';
import { savePages } from '@/features/service-worker/offline-support/saved-pages';
import {
  notificationClickHandler,
  notificationCloseHandler,
  pushNotificationHandler,
  pushSubscriptionChangeHandler,
} from '@/features/service-worker/push-notifications';
import { ServiceWorkerMessages } from '@/utils/service-worker-messages';

// Features register first: Serwist takes over their caching rules when it is created.
registerMapOfflineSupport();
const serwist = createSerwist();

const logToPostHog = (event: string, properties?: Record<string, unknown>): void => {
  void self.clients.matchAll().then((clients) => {
    for (const client of clients) {
      client.postMessage({
        type: ServiceWorkerMessages.CAPTURE_POSTHOG_EVENT,
        payload: { event, properties },
      });
    }
  });
};

// Ensures the global `self` variable is correctly
// typed as `ServiceWorkerGlobalScope`.
declare const self: ServiceWorkerGlobalScope;

// Push notifications
self.addEventListener('push', pushNotificationHandler(self));
self.addEventListener('pushsubscriptionchange', pushSubscriptionChangeHandler(self));
self.addEventListener('notificationclick', notificationClickHandler(self));
self.addEventListener('notificationclose', notificationCloseHandler);

// Service worker lifecycle events
self.addEventListener('install', (event) => {
  logToPostHog('service_worker_installing');
  event.waitUntil(
    (async (): Promise<void> => {
      // the browser drops a worker that misses a script or a page, and the previous one goes on
      await serwist.handleInstall(event);
      await keepPreviousBuildFiles(serwist).catch((error: unknown) =>
        console.warn('[SW] Could not keep the scripts of the previous build', error),
      );
      await loadReleasePages();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async (): Promise<void> => {
      await adoptReleasePages();
      await Promise.all([
        serwist.handleActivate(event),
        self.clients.claim(),
        pruneInactiveAppModeClients(self),
        deleteDownloadedScripts(),
      ]);

      // Selective Invalidation (Automated Lifecycle)
      // Only delete caches that are safe to prune (Assets/Fonts/Images are kept!). The pages of
      // other builds go with them.
      const expectedCaches = new Set<string>(Object.values(CACHE_NAMES));
      const currentCaches = await caches.keys();
      await forgetPageAges();
      await Promise.all(
        currentCaches.map((cacheName) => {
          if (!expectedCaches.has(cacheName) && !cacheName.includes('precache')) {
            console.log(`[SW] Pruning old cache: ${cacheName}`);
            return caches.delete(cacheName);
          }
          return Promise.resolve(false);
        }),
      );

      // so the open pages of the previous build load their next page from the server
      await reportBuildStatus();

      console.log('[SW] Activated and ready to handle requests.');
      logToPostHog('service_worker_activated');
    })(),
  );
});

// Message handler for App Mode and Offline Download
self.addEventListener('message', (event) => {
  const data = event.data as { type?: string } | undefined;

  if (data?.type === 'SET_APP_MODE' && event.source instanceof Client) {
    const clientId = event.source.id;
    event.waitUntil(
      (async (): Promise<void> => {
        await ensureAppModeInitialized();
        addAppModeClient(clientId);
        await persistAppModeClients();
        console.log(`[SW] Client registered for App Mode: ${clientId}`);
      })(),
    );
  }

  if (
    data?.type === ServiceWorkerMessages.START_OFFLINE_DOWNLOAD &&
    event.source instanceof Client
  ) {
    const clientId = event.source.id;
    const { locale, isInBackground } = data as { locale?: unknown; isInBackground?: unknown };
    event.waitUntil(
      (async (): Promise<void> => {
        const client = await self.clients.get(clientId);
        if (!client) return;

        const onProgress = (total: number, current: number): void => {
          client.postMessage({
            type: ServiceWorkerMessages.OFFLINE_DOWNLOAD_PROGRESS,
            payload: { total, current },
          });
        };
        const isComplete = await prefetchOfflinePages(
          clientId,
          onProgress,
          typeof locale === 'string' ? locale : undefined,
          isInBackground === true,
        ).catch((error: unknown) => {
          console.error('[SW] Offline download failed:', error);
          return false;
        });

        client.postMessage({
          type: isComplete
            ? ServiceWorkerMessages.OFFLINE_DOWNLOAD_COMPLETE
            : ServiceWorkerMessages.OFFLINE_DOWNLOAD_FAILED,
        });
        // the reader may have switched the language while it ran
        await keepSavedPagesInLanguage();
      })(),
    );
  }

  if (data?.type === ServiceWorkerMessages.CANCEL_OFFLINE_DOWNLOAD) cancelRunningDownload();

  const messageData = data as { type?: string; urls?: string[] } | undefined;
  if (
    messageData?.type === ServiceWorkerMessages.CACHE_DYNAMIC_ROUTES &&
    Array.isArray(messageData.urls)
  ) {
    event.waitUntil(
      (async (): Promise<void> => {
        for (const url of messageData.urls as string[]) {
          try {
            await cachePageAndScrape(url);
          } catch (error) {
            console.warn(`[SW] Failed to cache dynamic route ${url}:`, error);
          }
        }
      })(),
    );
  }

  if (data?.type === ServiceWorkerMessages.SAVE_PAGES) {
    const { locale } = data as { locale?: unknown };
    if (typeof locale === 'string') event.waitUntil(savePages(locale));
  }

  if (data?.type === ServiceWorkerMessages.KEEP_PAGES_IN_LANGUAGE) {
    const { locale } = data as { locale?: unknown };
    const chosen = asEnabledLocale(typeof locale === 'string' ? locale : undefined);
    if (chosen !== undefined) event.waitUntil(keepSavedPagesInLanguage(chosen));
  }

  if (data?.type === ServiceWorkerMessages.NETWORK_STATUS && event.source instanceof Client) {
    event.waitUntil(reportNetworkStatus(event.source));
  }

  // a page that started after the worker told the pages asks for it
  if (data?.type === ServiceWorkerMessages.BUILD_STATUS && event.source instanceof Client) {
    event.waitUntil(answerBuildStatus(event.source));
    event.waitUntil(completeDownloadOfRelease().then(() => keepSavedPagesInLanguage()));
  }

  if (data?.type === ServiceWorkerMessages.CHECK_OFFLINE_READY && event.source instanceof Client) {
    const client = event.source;
    event.waitUntil(
      (async (): Promise<void> => {
        const isReady = await isOfflineSupportEnabled();
        client.postMessage({
          type: ServiceWorkerMessages.CHECK_OFFLINE_READY,
          payload: { ready: isReady },
        });
      })(),
    );
  }

  if (data?.type === 'CLEAR_AUTH_CACHE') {
    event.waitUntil(
      (async (): Promise<void> => {
        await forgetCachedSession();
        console.log('[SW] Cleared next-auth-session-cache.');
      })(),
    );
  }

  // Sent by flushPersonalData on an explicit logout or a switch to another account.
  if (data?.type === ServiceWorkerMessages.CLEAR_PERSONAL_CACHES) {
    event.waitUntil(
      (async (): Promise<void> => {
        await clearPersonalCaches();
        console.log('[SW] Cleared the page and RSC caches of the previous user.');
      })(),
    );
  }
});

// Suppress network errors that occur during offline operation.
// Note: Draft mode requests bypass the fetch handler entirely (via __prerender_bypass cookie check),
// so these cache-related errors will only occur from non-draft-mode operations.
self.addEventListener('unhandledrejection', (event) => {
  const error: unknown = event.reason;
  if (
    error instanceof Error &&
    (error.name === 'QuotaExceededError' ||
      (error.name === 'NetworkError' && error.message.includes('Cache.put')) ||
      (error.name === 'TypeError' && error.message.includes('Failed to fetch')))
  ) {
    event.preventDefault();
    console.debug('[SW] Suppressed background error:', error);
    logToPostHog('service_worker_network_error', { error: String(error) });
  }
});

// Global fetch listener
self.addEventListener('fetch', handleFetchEvent(serwist));
