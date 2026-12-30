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
  isOfflineSupportEnabled,
  prefetchOfflinePages,
} from '@/features/service-worker/offline-support/prefetch';
import { keepSavedPagesInLanguage } from '@/features/service-worker/offline-support/saved-language';
import { saveProgramme } from '@/features/service-worker/offline-support/saved-programme';
import { pruneUnusedStaticFiles } from '@/features/service-worker/offline-support/static-file-pruning';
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
    serwist.handleInstall(event).catch((error: unknown) => {
      console.warn('[SW] Precache install error handled safely:', error);
    }),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async (): Promise<void> => {
      // Standard activation tasks
      await Promise.all([
        serwist.handleActivate(event),
        self.clients.claim(),
        pruneInactiveAppModeClients(self),
      ]);

      // Selective Invalidation (Automated Lifecycle)
      // Only delete caches that are safe to prune (Assets/Fonts/Images are kept!)
      const expectedCaches = new Set<string>(Object.values(CACHE_NAMES));
      const currentCaches = await caches.keys();
      await Promise.all(
        currentCaches.map((cacheName) => {
          if (!expectedCaches.has(cacheName) && !cacheName.includes('precache')) {
            console.log(`[SW] Pruning old cache: ${cacheName}`);
            return caches.delete(cacheName);
          }
          return Promise.resolve(false);
        }),
      );

      // An RSC payload only works in the build that rendered it: the router compares the build
      // id inside it with its own and reloads the whole page on a mismatch. The cache keys
      // survive a deploy (the `_rsc` hash covers only request headers), so nothing would ever
      // replace an entry the previous build wrote, and every offline navigation that hit one
      // flashed a blank page. The re-download below and the next online visits refill it.
      await caches.delete(CACHE_NAMES.RSC);
      // so the open pages of the previous build load their next page from the server
      await reportBuildStatus();

      // Handle offline cache update if previously enabled
      const offlineEnabled = await isOfflineSupportEnabled();
      if (offlineEnabled) {
        console.log('[SW] Service Worker updated. Flushing and redownloading offline content...');

        // Trigger redownload using reliable Client Claiming
        console.log('[SW] Triggering offline content redownload for all clients...');

        // Wait for control to be active
        await self.clients.claim();

        // Trigger internally for the SW itself
        void prefetchOfflinePages().then(() => keepSavedPagesInLanguage());
      }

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

  if (data?.type === ServiceWorkerMessages.SAVE_PROGRAMME) {
    const { locale } = data as { locale?: unknown };
    if (typeof locale === 'string') event.waitUntil(saveProgramme(locale));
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
    const { payload } = data as { payload?: { build?: unknown } };
    const build = typeof payload?.build === 'string' ? payload.build : undefined;
    // a page that has just started is the moment the last page of the old build may be gone
    event.waitUntil(answerBuildStatus(event.source, build).then(pruneUnusedStaticFiles));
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
