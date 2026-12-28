import {
  CACHE_NAMES,
  OFFLINE_ENABLED_FLAG,
  OFFLINE_PAGES_SAVED_FLAG,
  TIMEOUTS,
} from '@/features/service-worker/constants';
import {
  asEnabledLocale,
  offlinePageLocale,
} from '@/features/service-worker/offline-support/offline-fallback-page';
import {
  essentialOfflinePages,
  offlinePages,
} from '@/features/service-worker/offline-support/offline-pages';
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
 * @returns the complete response, a 404 included as the server's word that there is no such
 *   file, or undefined when it could not be had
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

      // Don't retry 404s - the resource doesn't exist
      if (response.ok || response.status === 404) {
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
  if (enabled) {
    await cache.put(OFFLINE_ENABLED_FLAG, new Response('true'));
    return;
  }
  await cache.delete(OFFLINE_PAGES_SAVED_FLAG);
  await cache.delete(OFFLINE_ENABLED_FLAG);
}

/**
 * Bumped when the offline download is thrown away, on a logout. A download still running then
 * stops writing pages it fetched with the previous user's cookie and does not report itself as
 * done.
 */
let downloadGeneration = 0;

/** Page fetches in progress, shared by concurrent requests for the same page. */
const inFlightPageRequests = new Map<string, Promise<boolean>>();

/** Stops a running offline download from writing any further pages or setting its flag. */
export function cancelRunningDownload(): void {
  downloadGeneration++;
  // The cancelled fetches keep running but no longer write; a new download must not wait on
  // them and end up with those pages missing.
  inFlightPageRequests.clear();
}

const inFlightAssetRequests = new Map<string, Promise<boolean>>();

/** Keeps a file for offline use. Resolves to whether it is there. */
async function cacheAsset(url: string): Promise<boolean> {
  // 1. Deduplicate concurrent identical requests
  const inFlight = inFlightAssetRequests.get(url);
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
    const existing = await cacheTarget.match(new Request(url, { mode: 'cors' }));
    if (existing) {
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

    if (response === undefined || response.status === 404) {
      console.warn(`[SW] Skipping cache for failed asset: ${url}`);
      return false;
    }

    const safeHeaders = cleanHeaders(response.headers);
    const safeResponse = new Response(await response.blob(), {
      status: response.status,
      statusText: response.statusText,
      headers: safeHeaders,
    });

    // Always cache using the ORIGINAL normalized URL (vectortiles0)
    await cacheTarget.put(new Request(url, { mode: 'cors' }), safeResponse);
    return true;
  };

  const promise = doCache();
  inFlightAssetRequests.set(url, promise);

  try {
    return await promise;
  } finally {
    inFlightAssetRequests.delete(url);
  }
}

function extractAssetUrls(htmlText: string, rscText?: string): string[] {
  const assets = new Set<string>();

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

  return [...assets];
}

/**
 * Keeps a page and its scripts and styles for offline use. Resolves to whether both are there;
 * the RSC payload is not needed, the router loads the document when it is missing.
 */
async function cacheSinglePageAndScrape(pageUrl: string): Promise<boolean> {
  const inFlight = inFlightPageRequests.get(pageUrl);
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

    if (response === undefined || response.status === 404) {
      console.warn(`[SW] Skipping page prefetch for failed URL: ${pageUrl}`);
      return false;
    }

    const htmlText = await response.text();
    const safeHeaders = cleanHeaders(response.headers);

    let rscText = '';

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

        if (rscResponse?.ok === true) {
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
            await rscCache.put(rscUrl, safeRscResponse.clone());
            // Also store under clean path variant for fast O(1) matching
            const cleanUrl = `${urlObject.origin}${getCleanAppPath(pageUrl)}`;
            const cleanRscUrl = `${cleanUrl}?_rsc`;
            await rscCache.put(cleanRscUrl, safeRscResponse.clone());
            await rscCache.put(cleanUrl, safeRscResponse);
            console.log(`[SW] RSC Cached (Confirmed Flight Data): ${rscUrl} and ${cleanRscUrl}`);
          } else {
            console.error(`[SW] SKIPPING RSC Cache for ${pageUrl}. Received ${finalContentType}`);
          }
        }
      }
    } catch (error) {
      console.warn(`[SW] RSC Network Error`, error);
    }

    // F. Extract and prefetch all JS & CSS chunk dependencies referenced in page HTML and RSC stream
    const extractedAssets = extractAssetUrls(htmlText, rscText);
    let hasAllAssets = true;
    if (extractedAssets.length > 0) {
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
            return anyCopy !== undefined;
          }),
        ),
      );
      hasAllAssets = results.every(Boolean);
    }

    if (generation !== downloadGeneration) return false;
    // Last, so a page of a new release never replaces a working copy without its scripts. A page
    // that was not there at all is better kept than not.
    if (hasAllAssets || (await pagesCache.match(pageUrl)) === undefined) {
      await pagesCache.put(
        pageUrl,
        new Response(htmlText, {
          status: response.status,
          statusText: response.statusText,
          headers: safeHeaders,
        }),
      );
    }
    return hasAllAssets;
  };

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
 * Downloads every page and asset kept for offline use.
 *
 * It succeeded when every page of `essentialOfflinePages` is saved with its scripts. The rest, the
 * map tiles and images among it, may be missing. A failed download changes nothing about an
 * earlier one: what that saved stays, and so does its flag. This also runs after an update of the
 * worker, where nobody would see it fail.
 *
 * @param clientId the page that asked, to report progress to
 * @param onProgress called after each page or asset, and every few seconds as a sign of life
 * @param savedLocale the language the reader chose, as the page read it from the locale cookie:
 *   a worker sees that cookie only where the browser has the Cookie Store API
 * @param setsFlag whether to record a success as "download done"; a page that also saves data
 *   records it itself once both are there, and finds `OFFLINE_PAGES_SAVED_FLAG` until then
 * @returns whether the download succeeded
 */
export async function prefetchOfflinePages(
  clientId?: string,
  onProgress?: (total: number, current: number) => void,
  savedLocale?: string,
  setsFlag = true,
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
    if (clientId !== undefined && clientId !== '' && onProgress !== undefined) {
      onProgress(totalItems, Math.min(processedItems, totalItems));
    }
  };
  const updateProgress = (): void => {
    processedItems++;
    reportProgress();
  };
  const signOfLife = setInterval(reportProgress, TIMEOUTS.DOWNLOAD_SIGN_OF_LIFE);
  const missingPages = new Set<string>(essentialOfflinePages);

  // 1. Prefetch Core HTML Pages FIRST so page shells are immediately available offline
  await Promise.all(
    [...pagesToPrefetch].map((pageUrl) =>
      pageLimit(async () => {
        try {
          if (await cachePageAndScrape(pageUrl)) missingPages.delete(pageUrl);
        } catch (error) {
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
      limit(async () => {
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
    console.log('[SW] Offline download was cancelled by a logout.');
    return false;
  }
  if (missingPages.size > 0) {
    console.warn('[SW] Offline download failed, pages missing:', [...missingPages]);
    return false;
  }

  if (setsFlag) {
    await setOfflineSupportEnabled(true);
  } else {
    const statusCache = await caches.open(OFFLINE_STATUS_CACHE);
    await statusCache.put(OFFLINE_PAGES_SAVED_FLAG, new Response('true'));
  }

  console.log('[SW] Prefetching complete.');
  return true;
}
