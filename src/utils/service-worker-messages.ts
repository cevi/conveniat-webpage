export const ServiceWorkerMessages = {
  START_OFFLINE_DOWNLOAD: 'START_OFFLINE_DOWNLOAD',
  CANCEL_OFFLINE_DOWNLOAD: 'CANCEL_OFFLINE_DOWNLOAD',
  OFFLINE_DOWNLOAD_PROGRESS: 'OFFLINE_DOWNLOAD_PROGRESS',
  OFFLINE_DOWNLOAD_COMPLETE: 'OFFLINE_DOWNLOAD_COMPLETE',
  OFFLINE_DOWNLOAD_FAILED: 'OFFLINE_DOWNLOAD_FAILED',
  CHECK_OFFLINE_READY: 'CHECK_OFFLINE_READY',
  CAPTURE_POSTHOG_EVENT: 'CAPTURE_POSTHOG_EVENT',
  PUSH_NAVIGATE: 'PUSH_NAVIGATE',
  GET_CLIENT_URL: 'GET_CLIENT_URL',
  CACHE_DYNAMIC_ROUTES: 'CACHE_DYNAMIC_ROUTES',
  /** Page to worker: `{ locale }`, the language the reader chose for the app. */
  KEEP_PAGES_IN_LANGUAGE: 'KEEP_PAGES_IN_LANGUAGE',
  CLEAR_PERSONAL_CACHES: 'CLEAR_PERSONAL_CACHES',
  /** Page to worker: `{ locale }`, keep Notfall, Home and the programme for offline use. */
  SAVE_PAGES: 'SAVE_PAGES',
  /** Worker to page: `{ reachable }`. Page to worker: a request for the current state. */
  NETWORK_STATUS: 'NETWORK_STATUS',
  /** Worker to page: `{ serverBuild }`. Page to worker: a request for the build it last saw. */
  BUILD_STATUS: 'BUILD_STATUS',
} as const;

/**
 * Set on a session answer the service worker made up rather than got from the network: the
 * cached session, or `null` when there is none. Whoever needs the server's verdict, like the
 * background session check, ignores such an answer and asks again once the network answers.
 */
export const ANSWERED_BY_SERVICE_WORKER_HEADER = 'X-Answered-By-Service-Worker';
