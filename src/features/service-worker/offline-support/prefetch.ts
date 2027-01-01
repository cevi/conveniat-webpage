import { CACHE_NAMES, OFFLINE_ENABLED_FLAG, TIMEOUTS } from '@/features/service-worker/constants';
import { isFailedRender } from '@/features/service-worker/offline-support/failed-render';
import {
  asEnabledLocale,
  offlinePageLocale,
} from '@/features/service-worker/offline-support/offline-fallback-page';
import { offlinePages } from '@/features/service-worker/offline-support/offline-pages';
import { offlineRegistry } from '@/features/service-worker/offline-support/offline-registry';
import { getCleanAppPath } from '@/features/service-worker/offline-support/rsc-utils';
import { Header, i18nConfig } from '@/types/types';
import { DesignModeTriggers } from '@/utils/design-codes';

export const OFFLINE_STATUS_CACHE = CACHE_NAMES.OFFLINE_STATUS;

// Simple p-limit implementation to avoid dependencies
const pLimit = (concurrency: number) => {
  const queue: (() => void)[] = [];
  let activeCount = 0;

  const next = (): void => {
    activeCount--;
    const task = queue.shift();
    if (task) task();
  };

  return async <T>(function_: () => Promise<T>): Promise<T> => {
    if (activeCount >= concurrency) {
      await new Promise<void>((resolve) => queue.push(resolve));
    }
    activeCount++;
    try {
      return await function_();
    } finally {
      next();
    }
  };
};

const limit = pLimit(TIMEOUTS.PREFETCH_CONCURRENCY);
// A page task waits for its chunks in `limit`, so it must never hold a slot of `limit` itself.
const pageLimit = pLimit(TIMEOUTS.PAGE_PREFETCH_CONCURRENCY);
const backgroundLimit = pLimit(TIMEOUTS.BACKGROUND_PREFETCH_CONCURRENCY);

export function getCacheNameForUrl(url: string): string {
  if (/\.css(\?.*)?$/i.test(url)) return CACHE_NAMES.CSS;
  if (/\.(woff2?|ttf|otf|eot)(\?.*)?$/i.test(url)) return CACHE_NAMES.FONTS;
  if (/\.(png|jpg|jpeg|svg|gif|webp|ico)(\?.*)?$/i.test(url)) return CACHE_NAMES.IMAGES;
  if (/\.js(\?.*)?$/i.test(url)) return CACHE_NAMES.JS;
  return CACHE_NAMES.OFFLINE_ASSETS;
}

function cleanHeaders(headers: Headers): Headers {
  const newHeaders = new Headers();
  for (const [key, value] of headers.entries()) {
    if (!['content-encoding', 'content-length'].includes(key.toLowerCase())) {
      newHeaders.append(key, value);
    }
  }
  return newHeaders;
}

/** When the running download started; undefined while none runs. */
let downloadStartedAt: number | undefined;
/** When the last byte of any download request arrived. */
let lastByteAt = 0;

/**
 * Whether the running download has had no answer for so long that asking for the rest is
 * pointless. Without it, every page and asset waited out its own retries on a dead network, and
 * the download took half an hour to fail.
 */
const hasNetworkGoneSilent = (): boolean =>
  downloadStartedAt !== undefined &&
  Date.now() - Math.max(downloadStartedAt, lastByteAt) > TIMEOUTS.DOWNLOAD_SILENCE;

/** Reads the whole body, and calls `onBytes` whenever a part of it arrives. */
async function readBody(response: Response, onBytes: () => void): Promise<Response> {
  const body = response.body?.pipeThrough(
    new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
      transform(chunk, controller): void {
        onBytes();
        controller.enqueue(chunk);
      },
    }),
  );
  const { status, statusText, headers } = response;
  return new Response(await new Response(body).blob(), { status, statusText, headers });
}

/**
 * Robust fetch wrapper with timeout, retries, and exponential backoff.
 * Optionally load-balances across map tile servers (vectortiles0-4).
 *
 * @returns the complete answer, which is not ok when the resource is missing or not for this
 *   reader, or undefined when no usable answer came
 */
async function fetchWithRetryAndTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs: number = TIMEOUTS.ASSET_FETCH,
  shouldLoadBalance = false,
): Promise<Response | undefined> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= TIMEOUTS.MAX_RETRIES; attempt++) {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      console.log(`[SW] Aborting fetch for ${url} because device is offline`);
      return undefined;
    }
    if (hasNetworkGoneSilent()) {
      console.warn(`[SW] Giving up on ${url}, the network stopped answering`);
      return undefined;
    }

    const controller = new AbortController();
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    // Load Balancing: Randomly select a server 0-4 for map tiles
    let targetUrl = url;
    if (shouldLoadBalance && url.includes('vectortiles')) {
      const randomServer = Math.floor(Math.random() * 5); // 0 to 4
      targetUrl = url.replace(/vectortiles[0-9]/, `vectortiles${randomServer}`);
    }

    try {
      if (attempt > 0) {
        // Exponential backoff: 500ms, 1000ms, 2000ms...
        const delay = TIMEOUTS.BACKOFF_BASE * Math.pow(2, attempt - 1);
        console.log(`[SW] Retry attempt ${attempt} for ${targetUrl} after ${delay}ms`);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }

      console.log(
        `[SW] Fetching: ${targetUrl} (Attempt ${attempt + 1}/${TIMEOUTS.MAX_RETRIES + 1})`,
      );
      timeoutId = setTimeout(() => controller.abort(), timeoutMs);
      const response = await fetch(targetUrl, { ...options, signal: controller.signal });

      // 401, 403 and 404 are the server's final word: there is nothing here for this reader
      if (response.ok || [401, 403, 404].includes(response.status)) {
        // a body can stall too: it may take as long as it needs while something keeps arriving
        return await readBody(response, () => {
          lastByteAt = Date.now();
          clearTimeout(timeoutId);
          timeoutId = setTimeout(() => controller.abort(), TIMEOUTS.ASSET_FETCH);
        });
      }

      console.warn(`[SW] Fetch failed with status ${response.status} for ${targetUrl}`);
      // Throw to trigger retry for other errors (5xx, etc.)
      throw new Error(`HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
      const isAbort = error instanceof DOMException && error.name === 'AbortError';
      console.warn(
        `[SW] Fetch error for ${targetUrl}: ${isAbort ? 'Timeout' : (error as Error).message}`,
      );
    } finally {
      clearTimeout(timeoutId);
    }
  }

  console.error(
    `[SW] Failed to download ${url} after ${TIMEOUTS.MAX_RETRIES + 1} attempts. Last error:`,
    lastError,
  );
  return undefined;
}

export async function isOfflineSupportEnabled(): Promise<boolean> {
  const cache = await caches.open(OFFLINE_STATUS_CACHE);
  const response = await cache.match(OFFLINE_ENABLED_FLAG);
  return response !== undefined;
}

export async function setOfflineSupportEnabled(enabled: boolean): Promise<void> {
  const cache = await caches.open(OFFLINE_STATUS_CACHE);
  await (enabled
    ? cache.put(OFFLINE_ENABLED_FLAG, new Response('true'))
    : cache.delete(OFFLINE_ENABLED_FLAG));
}

/**
 * Bumped when the offline download is thrown away, on a logout or by the user. A download still
 * running then asks for nothing more, stops writing pages it fetched with the previous user's
 * cookie and does not report itself as done.
 */
let downloadGeneration = 0;

/** Page fetches in progress, shared by concurrent requests for the same page. */
const inFlightPageRequests = new Map<string, Promise<boolean>>();
/** Stands in it for a run of `replaceSavedPages`; no page has this address. */
const REPLACEMENT_KEY = 'replacement';

type ProgressListener = (total: number, current: number) => void;

/** The download that runs, and who hears of its progress. */
let runningDownload: { result: Promise<boolean>; listeners: Set<ProgressListener> } | undefined;

/** Stops a running offline download from writing any further pages or setting its flag. */
export function cancelRunningDownload(): void {
  downloadGeneration++;
  runningDownload = undefined;
  // The cancelled fetches keep running but no longer write; a new download must not wait on
  // them and end up with those pages missing.
  inFlightPageRequests.clear();
}

/** How many page downloads this worker has started, see `idlePageDownloads`. */
let startedPageDownloads = 0;

/**
 * The number of page downloads so far, or undefined while one runs. The same number twice means
 * that no page and none of its files were stored in between.
 */
export function idlePageDownloads(): number | undefined {
  return inFlightPageRequests.size === 0 ? startedPageDownloads : undefined;
}

const NEXT_STATIC_PATH = '/_next/static/';

/**
 * The key a file is cached under. The name of a file under `/_next/static/` carries a hash of its
 * content, while the `?dpl=<build id>` Next.js adds to it changes with every release, so its key
 * is the bare path. Any other file keeps its URL.
 */
export function assetCacheKey(url: string): string {
  return url.startsWith(NEXT_STATIC_PATH) ? url.replace(/[?#].*$/, '') : url;
}

/** Whether a response is a page: a captive portal answers any URL with its login page. */
const isHtml = (response: Response): boolean =>
  response.headers.get('content-type')?.includes('text/html') === true;

/**
 * Whether a file under `/_next/static/` is already on the phone. `ignoreSearch` also finds the
 * copies that phones hold under `?dpl=<build id>`.
 *
 * The precache and the runtime caches count too, but their copy is added to `target`: the
 * precache drops the files of a build as soon as the next worker activates, and a page of that
 * build may still be open, see `pruneUnusedStaticFiles`.
 */
async function hasStaticFile(target: Cache, key: Request): Promise<boolean> {
  const options = { ignoreSearch: true, ignoreVary: true };
  const stored = await target.match(key, options);
  if (stored) {
    if (!isHtml(stored)) return true;
    // `match` returns the oldest entry, so this one would hide the file stored after it
    await target.delete(key, options);
  }
  const elsewhere = await caches.match(key, options);
  if (!elsewhere || isHtml(elsewhere)) return false;
  await target.put(key, elsewhere);
  return true;
}

const inFlightAssetRequests = new Map<string, Promise<boolean>>();

/** Keeps a file for offline use. Resolves to whether it is there. */
async function cacheAsset(url: string): Promise<boolean> {
  const cacheKey = assetCacheKey(url);
  const isStaticFile = cacheKey.startsWith(NEXT_STATIC_PATH);

  // 1. Deduplicate concurrent identical requests
  const inFlight = inFlightAssetRequests.get(cacheKey);
  if (inFlight !== undefined) return inFlight;

  const doCache = async (): Promise<boolean> => {
    // Determine target cache first
    const isMapTile = url.includes('vectortiles') || url.includes('geo.admin.ch');
    let cacheTarget: Cache;
    if (isMapTile) {
      cacheTarget = await caches.open(CACHE_NAMES.MAP_TILES);
    } else if (/\.(woff2?|ttf|otf|eot)(\?.*)?$/i.test(url)) {
      cacheTarget = await caches.open(CACHE_NAMES.FONTS);
    } else {
      cacheTarget = await caches.open(CACHE_NAMES.OFFLINE_ASSETS);
    }

    // Check if it already exists to prevent duplicate fetches
    const key = new Request(cacheKey, { mode: 'cors' });
    const exists = isStaticFile
      ? await hasStaticFile(cacheTarget, key)
      : (await cacheTarget.match(key)) !== undefined;
    if (exists) {
      return true;
    }

    const isSameOrigin =
      url.startsWith('/') || new URL(url, location.origin).origin === location.origin;

    const response = await fetchWithRetryAndTimeout(
      url,
      {
        mode: 'cors',
        ...(isSameOrigin
          ? {
              headers: {
                [DesignModeTriggers.HEADER_IMPLICIT]: 'true',
              },
            }
          : {}),
      },
      TIMEOUTS.ASSET_FETCH,
      isMapTile,
    );

    if (response?.ok !== true) {
      console.warn(`[SW] Skipping cache for failed asset: ${url}`);
      return false;
    }
    // Its key is the same in every build, so a wrong copy would stay for as long as the file does.
    if (isStaticFile && isHtml(response)) {
      console.warn(`[SW] Skipping cache for a static file answered with a page: ${url}`);
      return false;
    }

    const safeHeaders = cleanHeaders(response.headers);
    const safeResponse = new Response(await response.blob(), {
      status: response.status,
      statusText: response.statusText,
      headers: safeHeaders,
    });

    // Always cache using the ORIGINAL normalized URL (vectortiles0)
    await cacheTarget.put(key, safeResponse);
    return true;
  };

  const promise = doCache();
  inFlightAssetRequests.set(cacheKey, promise);

  try {
    return await promise;
  } finally {
    inFlightAssetRequests.delete(cacheKey);
  }
}

/**
 * The scripts, stylesheets and fonts a page or its RSC payload names, each file once. A tag names
 * a file with `?dpl=<build id>` and the Flight stream names it without; the tag's URL wins, as it
 * is the one the page itself requests.
 */
export function extractAssetUrls(htmlText: string, rscText?: string): string[] {
  const urls = new Map<string, string>();
  const assets = {
    add: (url: string): void => {
      const key = assetCacheKey(url);
      if (!urls.has(key)) urls.set(key, url);
    },
  };

  // 1. Script tags: <script src="...">
  const scriptRegex = /<script[^>]+src=["']([^"']+)["']/gi;
  let match: RegExpExecArray | null = scriptRegex.exec(htmlText);
  while (match !== null) {
    if (
      match[1] !== undefined &&
      (match[1].startsWith('/_next/static/') || match[1].endsWith('.js'))
    ) {
      assets.add(match[1]);
    }
    match = scriptRegex.exec(htmlText);
  }

  // 2. Link stylesheet tags: <link ... href="...">
  const linkRegex = /<link[^>]+href=["']([^"']+)["']/gi;
  match = linkRegex.exec(htmlText);
  while (match !== null) {
    if (
      match[1] !== undefined &&
      (match[1].startsWith('/_next/static/') || match[1].endsWith('.css'))
    ) {
      assets.add(match[1]);
    }
    match = linkRegex.exec(htmlText);
  }

  // 3. Next.js static chunk paths referenced in HTML & RSC Flight stream
  const chunkRegex =
    /(?:\/_next\/)?static\/(?:chunks|css|media)\/[a-zA-Z0-9_.~%\-/]+\.(?:js|css|woff2?|ttf)/g;
  match = chunkRegex.exec(htmlText);
  while (match !== null) {
    if (match[0].length > 0) {
      const fullPath = match[0].startsWith('/_next/') ? match[0] : `/_next/${match[0]}`;
      assets.add(fullPath);
    }
    match = chunkRegex.exec(htmlText);
  }

  if (rscText !== undefined && rscText !== '') {
    match = chunkRegex.exec(rscText);
    while (match !== null) {
      if (match[0].length > 0) {
        const fullPath = match[0].startsWith('/_next/') ? match[0] : `/_next/${match[0]}`;
        assets.add(fullPath);
      }
      match = chunkRegex.exec(rscText);
    }
  }

  return [...urls.values()];
}

/**
 * Keeps the scripts, styles and fonts a page or its RSC payload names for offline use.
 *
 * @returns whether all of them are on the phone
 */
async function cacheFilesOfPage(
  pageUrl: string,
  htmlText: string,
  rscText?: string,
): Promise<boolean> {
  const extractedAssets = extractAssetUrls(htmlText, rscText);
  console.log(
    `[SW] Extracted ${extractedAssets.length} static JS/CSS chunk dependencies from ${pageUrl}`,
  );
  const results = await Promise.all(
    extractedAssets.map((assetUrl) =>
      limit(async () => {
        try {
          if (await cacheAsset(assetUrl)) return true;
        } catch (error) {
          console.warn(`Chunk asset prefetch failed: ${assetUrl}`, error);
        }
        // the precache usually has it too, and offline any cached copy answers
        const anyCopy = await caches.match(assetUrl, { ignoreSearch: true, ignoreVary: true });
        return anyCopy !== undefined && !isHtml(anyCopy);
      }),
    ),
  );
  return results.every(Boolean);
}

/** A page fetched with all its scripts and styles, not yet in the caches. */
export interface FetchedPage {
  url: string;
  html: string;
  /** Puts the page in place of the saved one, unless the reader logged out meanwhile. */
  store: () => Promise<void>;
}

/**
 * Keeps a page and its scripts and styles for offline use. The RSC payload is not needed, the
 * router loads the document when it is missing.
 *
 * @param onFetched gets the page instead of the caches, for a caller that replaces several pages
 *   at once. It is not called for a page that is incomplete or that the server does not have.
 * @returns whether both are there, or the server has no such page for this reader. A page that failed
 *   to render is not there, and an earlier copy of it stays.
 */
async function cacheSinglePageAndScrape(
  pageUrl: string,
  onFetched?: (page: FetchedPage) => void,
): Promise<boolean> {
  const inFlight = onFetched === undefined ? inFlightPageRequests.get(pageUrl) : undefined;
  if (inFlight !== undefined) return inFlight;

  const doPageCache = async (): Promise<boolean> => {
    const generation = downloadGeneration;
    console.log(`[SW] Fetching HTML for: ${pageUrl}`);
    const pagesCache = await caches.open(CACHE_NAMES.PAGES);
    const rscCache = await caches.open(CACHE_NAMES.RSC);

    // Use robust fetch with timeout for page HTML
    const response = await fetchWithRetryAndTimeout(
      pageUrl,
      {
        credentials: 'same-origin',
        headers: {
          Accept: 'text/html',
          [DesignModeTriggers.HEADER_IMPLICIT]: 'true',
          [Header.OFFLINE_DOWNLOAD]: '1',
        },
      },
      TIMEOUTS.ASSET_FETCH,
      false, // No load balancing for pages
    );

    if (response?.ok !== true) {
      console.warn(`[SW] Skipping page prefetch for failed URL: ${pageUrl}`);
      return response !== undefined;
    }
    if (await isFailedRender(response)) {
      console.warn(`[SW] Not saving ${pageUrl}, it failed to render on the server`);
      return false;
    }

    const htmlText = await response.text();
    const safeHeaders = cleanHeaders(response.headers);

    let rscText = '';
    let storeRsc: (() => Promise<void>) | undefined;

    // E. Prefetch RSC (Updated Logic)
    const urlObject = new URL(pageUrl, location.origin);
    // We start by trying the clean URL (empty value)
    urlObject.searchParams.append('_rsc', '');
    const rscUrl = urlObject.toString().replace('_rsc=', '_rsc');

    const rscHeaders = {
      RSC: '1',
      [DesignModeTriggers.HEADER_IMPLICIT]: 'true',
      [Header.OFFLINE_DOWNLOAD]: '1',
    };

    try {
      let rscResponse = await fetchWithRetryAndTimeout(
        rscUrl,
        {
          credentials: 'same-origin',
          headers: rscHeaders,
        },
        TIMEOUTS.RSC_FETCH,
        false,
      );

      if (rscResponse === undefined) {
        console.warn(`[SW] RSC Prefetch failed for ${rscUrl}`);
      } else {
        const contentType = rscResponse.headers.get('content-type');
        const isRscData = contentType?.includes('text/x-component');

        // RETRY STRATEGY: If we got HTML (200 OK) instead of RSC, try adding a dummy value.
        if (rscResponse.ok && isRscData === false) {
          console.warn(`[SW] RSC Prefetch returned HTML for ${rscUrl}. Retrying with hash...`);

          const retryUrl = new URL(pageUrl, location.origin);
          retryUrl.searchParams.append('_rsc', '1');

          rscResponse = await fetchWithRetryAndTimeout(
            retryUrl.toString(),
            {
              credentials: 'same-origin',
              headers: rscHeaders,
            },
            TIMEOUTS.RSC_FETCH,
            false,
          );
        }

        if (rscResponse?.ok === true && !(await isFailedRender(rscResponse))) {
          const finalContentType = rscResponse.headers.get('content-type');
          if (finalContentType?.includes('text/x-component') === true) {
            const safeRscHeaders = cleanHeaders(rscResponse.headers);
            const rscBlob = await rscResponse.blob();
            rscText = await rscBlob.text();

            const safeRscResponse = new Response(rscText, {
              status: rscResponse.status,
              headers: safeRscHeaders,
            });

            if (generation !== downloadGeneration) return false;
            storeRsc = async (): Promise<void> => {
              await rscCache.put(rscUrl, safeRscResponse.clone());
              // Also store under clean path variant for fast O(1) matching
              const cleanUrl = `${urlObject.origin}${getCleanAppPath(pageUrl)}`;
              const cleanRscUrl = `${cleanUrl}?_rsc`;
              await rscCache.put(cleanRscUrl, safeRscResponse.clone());
              await rscCache.put(cleanUrl, safeRscResponse);
              console.log(`[SW] RSC Cached (Confirmed Flight Data): ${rscUrl} and ${cleanRscUrl}`);
            };
            if (onFetched === undefined) await storeRsc();
          } else {
            console.error(`[SW] SKIPPING RSC Cache for ${pageUrl}. Received ${finalContentType}`);
          }
        }
      }
    } catch (error) {
      console.warn(`[SW] RSC Network Error`, error);
    }

    // F. Extract and prefetch all JS & CSS chunk dependencies referenced in page HTML and RSC stream
    const hasAllAssets = await cacheFilesOfPage(pageUrl, htmlText, rscText);

    if (generation !== downloadGeneration) return false;
    const storeHtml = (): Promise<void> =>
      pagesCache.put(
        pageUrl,
        new Response(htmlText, {
          status: response.status,
          statusText: response.statusText,
          headers: safeHeaders,
        }),
      );
    if (onFetched !== undefined) {
      const store = async (): Promise<void> => {
        if (generation !== downloadGeneration) return;
        await storeHtml();
        await storeRsc?.();
      };
      if (hasAllAssets) onFetched({ url: pageUrl, html: htmlText, store });
      return hasAllAssets;
    }
    // Last, so a page of a new release never replaces a working copy without its scripts. A page
    // that was not there at all is better kept than not.
    if (hasAllAssets || (await pagesCache.match(pageUrl)) === undefined) await storeHtml();
    return hasAllAssets;
  };

  if (onFetched !== undefined) return doPageCache();
  startedPageDownloads++;
  const promise = doPageCache();
  inFlightPageRequests.set(pageUrl, promise);

  try {
    return await promise;
  } finally {
    if (inFlightPageRequests.get(pageUrl) === promise) inFlightPageRequests.delete(pageUrl);
  }
}

export async function cachePageAndScrape(pageUrl: string): Promise<boolean> {
  return cacheSinglePageAndScrape(pageUrl);
}

/**
 * Keeps the scripts and styles of a page the reader has just loaded, and says whether the page may
 * now be saved in place of the copy on the phone. Right after a release the page is of the new
 * build, while the phone may hold the files of the previous one only: until the new ones are there,
 * and when one of them cannot be had, the copy saved earlier has to stay. Without such a copy an
 * incomplete page is better than none.
 *
 * It also keeps the files of this page when the next release empties the precache.
 *
 * @param pageUrl the address the page is saved under
 * @param html the page
 */
export async function mayReplaceSavedPage(pageUrl: string, html: string): Promise<boolean> {
  const generation = downloadGeneration;
  const isComplete = async (): Promise<boolean> => {
    if (await cacheFilesOfPage(pageUrl, html)) return true;
    const pages = await caches.open(CACHE_NAMES.PAGES);
    // offline, a copy under another query answers as well
    const copy = await pages.match(pageUrl, { ignoreSearch: true, ignoreVary: true });
    if (copy === undefined) return true;
    console.warn(`[SW] Not saving ${pageUrl}, some of its scripts or styles are missing`);
    return false;
  };

  // counts as a page download, so none of its files is pruned meanwhile
  startedPageDownloads++;
  const key = `${pageUrl}#${startedPageDownloads}`;
  const promise = isComplete();
  inFlightPageRequests.set(key, promise);
  try {
    // after a logout the page is the previous user's
    return (await promise) && generation === downloadGeneration;
  } finally {
    inFlightPageRequests.delete(key);
  }
}

/** Whether the offline download is running, which writes every page anew. */
export const isDownloadRunning = (): boolean => downloadStartedAt !== undefined;

/**
 * Fetches pages with their scripts and styles, and puts them in place of the saved ones only once
 * all of them are there. Until then, and when it fails, the saved pages stay as they are.
 *
 * @param pageUrls their paths, with the query
 * @param isUsable whether a fetched page is what the caller asked for
 * @returns whether the pages were replaced
 */
export async function replaceSavedPages(
  pageUrls: string[],
  isUsable: (page: FetchedPage) => boolean,
): Promise<boolean> {
  const fetchAndReplace = async (): Promise<boolean> => {
    const fetched: FetchedPage[] = [];
    const failed: string[] = [];
    await Promise.all(
      pageUrls.map((pageUrl) =>
        pageLimit(async () => {
          if (failed.length > 0) return;
          const isFetched = await cacheSinglePageAndScrape(pageUrl, (page) => {
            if (isUsable(page)) fetched.push(page);
            else failed.push(page.url);
          }).catch(() => false);
          if (!isFetched) failed.push(pageUrl);
        }),
      ),
    );
    if (failed.length > 0) return false;

    // a payload in the cache answers before the page does, under a key of its own per link
    const replaced = new Set(
      fetched.map(({ url }) => getCleanAppPath(new URL(url, location.origin).pathname)),
    );
    const rscCache = await caches.open(CACHE_NAMES.RSC);
    for (const key of await rscCache.keys()) {
      if (replaced.has(getCleanAppPath(new URL(key.url).pathname))) await rscCache.delete(key);
    }
    for (const page of fetched) await page.store();
    return true;
  };

  // counts as one page download, so no script it relies on is pruned before the pages are saved
  startedPageDownloads++;
  const promise = fetchAndReplace();
  inFlightPageRequests.set(REPLACEMENT_KEY, promise);
  try {
    return await promise;
  } finally {
    if (inFlightPageRequests.get(REPLACEMENT_KEY) === promise) {
      inFlightPageRequests.delete(REPLACEMENT_KEY);
    }
  }
}

/**
 * Downloads every page and asset kept for offline use, or joins the download that runs: the page
 * that started it may be gone, and the next one asks again.
 *
 * A failed download changes nothing about an earlier one: what that saved stays, and so does its
 * flag. This also runs after an update of the worker, where nobody would see it fail.
 *
 * @param clientId the page that asked, to report progress to
 * @param onProgress called after each page or asset, and every few seconds as a sign of life
 * @param savedLocale the language the reader chose, as the page read it from the locale cookie:
 *   a worker sees that cookie only where the browser has the Cookie Store API
 * @param isInBackground whether the user is doing something else meanwhile, see
 *   `BACKGROUND_PREFETCH_CONCURRENCY`
 * @returns whether the download is complete, and recorded as done. A page the server did not
 *   answer for or without its scripts, or a connection that is gone, leaves the app incomplete
 *   offline. Map tiles and images may be missing.
 */
export async function prefetchOfflinePages(
  clientId?: string,
  onProgress?: ProgressListener,
  savedLocale?: string,
  isInBackground = false,
): Promise<boolean> {
  const listener = clientId === undefined || clientId === '' ? undefined : onProgress;
  if (runningDownload !== undefined) {
    if (listener) runningDownload.listeners.add(listener);
    return runningDownload.result;
  }
  const listeners = new Set(listener ? [listener] : []);
  const download = {
    result: downloadPagesAndAssets(listeners, savedLocale, isInBackground),
    listeners,
  };
  runningDownload = download;
  try {
    return await download.result;
  } finally {
    if (runningDownload === download) runningDownload = undefined;
  }
}

async function downloadPagesAndAssets(
  listeners: Set<ProgressListener>,
  savedLocale: string | undefined,
  isInBackground: boolean,
): Promise<boolean> {
  const generation = downloadGeneration;
  const startedAt = Date.now();
  downloadStartedAt = startedAt;
  // Use Type assertion for global Serwist config (injected by Webpack)
  const swManifest =
    (globalThis as unknown as { __SW_MANIFEST?: ({ url: string } | string)[] }).__SW_MANIFEST ?? [];
  const manifestUrls = swManifest.map((entry) => (typeof entry === 'string' ? entry : entry.url));

  const pagesToPrefetch = new Set<string>(offlinePages);
  // `/` is the German homepage, whatever the reader's language: add theirs.
  const homeLocale =
    asEnabledLocale(savedLocale) ?? (await offlinePageLocale(new URL('/', location.origin)));
  if (homeLocale !== i18nConfig.defaultLocale) pagesToPrefetch.add(`/${homeLocale}`);

  const registryPages = offlineRegistry.getPrefetchUrls();
  for (const url of registryPages) pagesToPrefetch.add(url);

  const registryAssets = offlineRegistry.getPrecacheAssets();
  const allAssetsToPrefetch = new Set([...registryAssets, ...manifestUrls]);

  const totalItems = pagesToPrefetch.size + allAssetsToPrefetch.size;
  let processedItems = 0;

  console.log(
    `[SW] Prefetching ${pagesToPrefetch.size} pages and ${allAssetsToPrefetch.size} assets (total: ${totalItems})`,
  );

  const reportProgress = (): void => {
    for (const listener of listeners) listener(totalItems, Math.min(processedItems, totalItems));
  };
  const updateProgress = (): void => {
    processedItems++;
    reportProgress();
  };
  const signOfLife = setInterval(reportProgress, TIMEOUTS.DOWNLOAD_SIGN_OF_LIFE);
  let failedPages = 0;

  // 1. Prefetch Core HTML Pages FIRST so page shells are immediately available offline
  await Promise.all(
    [...pagesToPrefetch].map((pageUrl) =>
      (isInBackground ? backgroundLimit : pageLimit)(async () => {
        if (generation !== downloadGeneration) return;
        try {
          if (!(await cachePageAndScrape(pageUrl))) failedPages++;
        } catch (error) {
          failedPages++;
          console.error(`Page prefetch failed: ${pageUrl}`, error);
        } finally {
          updateProgress();
        }
      }),
    ),
  );

  // 2. Prefetch Registry Assets & Serwist Manifest Assets
  await Promise.all(
    [...allAssetsToPrefetch].map((url) =>
      (isInBackground ? backgroundLimit : limit)(async () => {
        if (generation !== downloadGeneration) return;
        try {
          await cacheAsset(url);
        } catch (error) {
          console.warn(`Asset prefetch failed: ${url}`, error);
        } finally {
          updateProgress();
        }
      }),
    ),
  );

  clearInterval(signOfLife);
  if (downloadStartedAt === startedAt) downloadStartedAt = undefined;

  if (generation !== downloadGeneration) {
    console.log('[SW] Offline download was cancelled.');
    return false;
  }
  if (failedPages > 0 || !navigator.onLine) {
    console.warn('[SW] Offline download is incomplete.');
    return false;
  }

  await setOfflineSupportEnabled(true);

  console.log('[SW] Prefetching complete.');
  return true;
}
