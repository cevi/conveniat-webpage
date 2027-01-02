import { deploymentId } from '@/config/deployment-id';

/** Start of the names of the caches with the pages and their payloads, one of each per build. */
const PAGES_CACHE_PREFIX = 'pages-cache-';
const RSC_CACHE_PREFIX = 'next-rsc-cache-';

export const CACHE_NAMES = {
  // One build each. A page works only with the scripts of the build that rendered it, so a new
  // worker fills its own caches while it installs, see `release-pages.ts`, and the previous worker
  // goes on with its own until then. The ones of other builds go when the new worker takes over.
  PAGES: `${PAGES_CACHE_PREFIX}${deploymentId}`,
  RSC: `${RSC_CACHE_PREFIX}${deploymentId}`,
  // The scripts and styles of the build before, for its pages that are still open.
  PREVIOUS_BUILD_FILES: `previous-build-files-${deploymentId}`,

  // Assets
  CSS: 'next-css-cache-v1',
  JS: 'next-js-cache-v1',
  IMAGES: 'images-cache-v1',
  FONTS: 'next-fonts-cache-v1',
  NEXTJS_FONTS: 'nextjs-fonts-cache-v1',

  // Offline Features
  OFFLINE_ASSETS: 'offline-assets-cache-v1',
  // The PDFs and images of the emergency cards, see `offline-files.ts`.
  OFFLINE_FILES: 'offline-files-cache-v1',
  // The camp map of the offline download. Nothing in it expires.
  MAP_TILES: 'map-tiles-cache-v1',
  // Everything else someone looked at on the map, limited in number and age.
  MAP_TILES_BROWSED: 'map-browsed-tiles-cache-v1',
  OFFLINE_STATUS: 'offline-status-cache-v1',
  APP_MODE: 'app-mode-persistence-v1',
  AUTH_SESSION: 'next-auth-session-cache',
} as const;

/**
 * Key in the `OFFLINE_STATUS` cache that records a completed offline download, and the build it was
 * completed in.
 *
 * Absolute, because the Cache API resolves a relative key against the URL of whoever asks: the
 * worker wrote `/offline-enabled` (relative to `/sw.js`) and the settings page looked for
 * `/app/offline-enabled`, so the switch showed every finished download as off after a reload.
 */
export const OFFLINE_ENABLED_FLAG = '/offline-enabled';

/**
 * Start of the keys in the `OFFLINE_STATUS` cache that hold the build and language a page was saved
 * in, followed by the address of the page, see `saved-pages.ts`.
 */
export const SAVED_PAGE_FLAG = '/saved-page';

/**
 * Key in the `OFFLINE_STATUS` cache that gets a new value whenever somebody logs in or out. Pages
 * fetched under an earlier value may be rendered for somebody else.
 */
export const USER_CHANGE_FLAG = '/user-change';

/**
 * Key in the `OFFLINE_STATUS` cache with the value of `USER_CHANGE_FLAG` the pages of a worker that
 * is still installing were fetched under, and its build.
 */
export const RELEASE_PAGES_USER_FLAG = '/release-pages-user';

/** Key in the `OFFLINE_STATUS` cache that names the language of the saved RSC payloads. */
export const PAYLOAD_LANGUAGE_FLAG = '/payload-language';

export const TIMEOUTS = {
  DEFAULT_FETCH: 10_000, // 10 seconds
  RSC_FETCH: 3000, // 3 seconds
  // The entrypoint gives up on a session check that is still loading after 3 s and shows the
  // server as unreachable, so the worker has to answer from its cache before that.
  SESSION_FETCH: 2500,
  // How long a document, RSC or session request waits for the network before the cache answers,
  // once an earlier request went unanswered (see network-reachability.ts). Long enough for a
  // server that answers again, short enough not to be felt on wifi without an uplink.
  SLOW_NETWORK: 500,
  // How long a network may take for an answer before the app counts as offline. A tRPC request
  // gives up after the same time, so a line is either one the app works on or reported as none.
  NO_ANSWER: 10_000,
  PREFETCH_CONCURRENCY: 20, // High concurrency to utilize HTTP/2 streams for map tiles
  // Pages of the offline download run in a pool of their own: a page waits for its chunks, so
  // sharing the asset pool deadlocks as soon as the pages fill it.
  PAGE_PREFETCH_CONCURRENCY: 6,
  // For the pages, and then for the assets, of a download that goes on while the app is in use.
  // Few, so that what the user opens does not have to share a slow connection with it.
  BACKGROUND_PREFETCH_CONCURRENCY: 2,
  ASSET_FETCH: 15_000, // 15 seconds per asset
  // An offline download that got no byte for this long gives up on everything it still lacks.
  // Two unanswered attempts at a file fit in, so one dropped connection does not end it.
  DOWNLOAD_SILENCE: 40_000,
  // How often the worker tells the page that the download is still running.
  DOWNLOAD_SIGN_OF_LIFE: 10_000,
  // Without a word from the worker for this long the page takes it for dead. Longer than all
  // attempts for one resource, as a worker of an earlier release speaks up only in between.
  PROGRESS_STALL: 65_000,
  MAX_RETRIES: 3, // Retry failed fetches up to 3 times
  BACKOFF_BASE: 500, // Start with 500ms delay
  // How long a worker that installs goes on asking for the pages it can do without. The browser
  // ends an installation that takes minutes.
  INSTALL_OTHER_PAGES: 60_000,
} as const;

/**
 * The names of the caches with pages, or with RSC payloads, of every build on this phone: the
 * worker in charge can be of another build than the page or the worker that asks.
 */
export const cacheNamesOfAllBuilds = async (kind: 'PAGES' | 'RSC'): Promise<string[]> => {
  const prefix = kind === 'PAGES' ? PAGES_CACHE_PREFIX : RSC_CACHE_PREFIX;
  const names = await caches.keys();
  return names.filter((name) => name.startsWith(prefix));
};
