import {
  addAppModeClient,
  ensureAppModeInitialized,
  isClientInAppMode,
  persistAppModeClients,
} from '@/features/service-worker/app-mode';
import { CACHE_NAMES, TIMEOUTS } from '@/features/service-worker/constants';
import {
  isOfOwnBuild,
  reportSkewRefusal,
  reportStaleBuildPage,
  servedPage,
} from '@/features/service-worker/offline-support/build-skew-reporting';
import { isFailedRender } from '@/features/service-worker/offline-support/failed-render';
import { normalizeTileUrl } from '@/features/service-worker/offline-support/map-viewer';
import {
  confirmNetworkFailure,
  isNetworkUnreachable,
  markNetworkReachable,
  markNetworkUnreachable,
} from '@/features/service-worker/offline-support/network-reachability';
import {
  isAppPage,
  offlinePageHtml,
  offlinePageLocale,
  reconnectingPageHtml,
} from '@/features/service-worker/offline-support/offline-fallback-page';
import { offlineFiles } from '@/features/service-worker/offline-support/offline-files';
import {
  findReplayableSiblingKey,
  getCleanAppPath,
  matchCachedRsc,
  sanitizeRscResponse,
} from '@/features/service-worker/offline-support/rsc-utils';
import { forgetSavedPages } from '@/features/service-worker/offline-support/saved-pages';
import {
  distrustSavedStart,
  isStartDocument,
  mayUseSavedSession,
  noteSavedStart,
  savedStartFor,
  trustSavedStart,
} from '@/features/service-worker/offline-support/saved-start';
import { DesignModeTriggers } from '@/utils/design-codes';
import { isDraftMode } from '@/utils/draft-mode';
import { isOfflineFile } from '@/utils/offline-file';
import {
  ANSWERED_BY_SERVICE_WORKER_HEADER,
  ServiceWorkerMessages,
} from '@/utils/service-worker-messages';
import { isNativeAppUserAgent } from '@/utils/standalone-check';
import type { Serwist } from 'serwist';

declare const self: ServiceWorkerGlobalScope;

/** URLs already reported in this SW lifecycle to prevent duplicate PostHog events on browser retries. */
const reportedImage404s = new Set<string>();

const logImage404ToPostHog = async (url: string, clientId: string): Promise<void> => {
  if (reportedImage404s.has(url)) return;
  reportedImage404s.add(url);

  console.error(`[SW] Image not found (404): ${url}`);

  try {
    const message = {
      type: ServiceWorkerMessages.CAPTURE_POSTHOG_EVENT,
      payload: {
        event: 'image_load_error',
        properties: {
          $exception_message: `Image not found: ${url}`,
          error: 'Image 404 Not Found',
          url,
        },
      },
    };

    // Try the specific client first; fall back to broadcasting to all clients
    // (matches the pattern used by logToPostHog in sw.ts)
    const client = clientId === '' ? undefined : await self.clients.get(clientId);
    if (client) {
      client.postMessage(message);
    } else {
      const clients = await self.clients.matchAll();
      for (const c of clients) {
        c.postMessage(message);
      }
    }
  } catch (error) {
    console.debug('[SW] Failed to report image 404 to PostHog', error);
  }
};

async function matchCachedPage(originalUrl: string): Promise<Response | undefined> {
  const pagesCache = await caches.open(CACHE_NAMES.PAGES);
  const urlObject = new URL(originalUrl);
  const cleanPath = getCleanAppPath(urlObject.pathname);

  // 1. Exact Match, then the same path with any query. The query can decide what the page shows:
  // `/app/schedule` is the list and `/app/schedule?id=…` a block.
  let match =
    (await pagesCache.match(originalUrl, { ignoreVary: true })) ??
    (await pagesCache.match(originalUrl, { ignoreVary: true, ignoreSearch: true }));
  if (match) return match;

  // 2. Clean Path Match
  const cleanUrl = `${urlObject.origin}${cleanPath}`;
  match = await pagesCache.match(cleanUrl, { ignoreVary: true, ignoreSearch: true });
  if (match) return match;

  // 3. Match across any keys in pagesCache by clean app path
  const keys = await pagesCache.keys();
  const matchingKey = keys.find((keyRequest) => {
    const keyPath = getCleanAppPath(new URL(keyRequest.url).pathname);
    return keyPath === cleanPath;
  });

  if (matchingKey) {
    match = await pagesCache.match(matchingKey, { ignoreVary: true, ignoreSearch: true });
    if (match) return match;
  }

  // 4. REPLAYABLE DYNAMIC ROUTE SHELL (e.g. /app/chat/<a>/details -> /app/chat/<b>/details).
  // Runs before the chat fallback, which would otherwise serve the chat overview document.
  const siblingKey = findReplayableSiblingKey(keys, cleanPath);
  if (siblingKey) {
    match = await pagesCache.match(siblingKey, { ignoreVary: true, ignoreSearch: true });
    if (match) return match;
  }

  // 5. CHAT FALLBACK
  if (cleanPath.startsWith('/app/chat')) {
    const chatKey = keys.find(
      (keyRequest) => getCleanAppPath(new URL(keyRequest.url).pathname) === '/app/chat',
    );
    if (chatKey) {
      match = await pagesCache.match(chatKey, { ignoreVary: true, ignoreSearch: true });
      if (match) return match;
    }
  }

  // 6. SCHEDULE FALLBACK
  if (cleanPath.startsWith('/app/schedule')) {
    const schedKey = keys.find(
      (keyRequest) => getCleanAppPath(new URL(keyRequest.url).pathname) === '/app/schedule',
    );
    if (schedKey) {
      match = await pagesCache.match(schedKey, { ignoreVary: true, ignoreSearch: true });
      if (match) return match;
    }
  }

  // 7. HELPER PORTAL FALLBACK
  if (cleanPath.startsWith('/app/helper-portal')) {
    const helperKey = keys.find(
      (keyRequest) => getCleanAppPath(new URL(keyRequest.url).pathname) === '/app/helper-portal',
    );
    if (helperKey) {
      match = await pagesCache.match(helperKey, { ignoreVary: true, ignoreSearch: true });
      if (match) return match;
    }
  }

  // 8. MAP FALLBACK
  if (cleanPath.startsWith('/app/map')) {
    const mapKey = keys.find(
      (keyRequest) => getCleanAppPath(new URL(keyRequest.url).pathname) === '/app/map',
    );
    if (mapKey) {
      match = await pagesCache.match(mapKey, { ignoreVary: true, ignoreSearch: true });
      if (match) return match;
    }
  }

  // No fallback below /app/emergency: in place of the page that practises the alarm it would show
  // the slider that raises a real one.

  // No fallback to another section's page: answering /app/material with the dashboard showed
  // the dashboard under the material URL, with the tab bar pointing at a page that was not
  // there. The caller answers with the offline page instead, which says what is going on.
  return undefined;
}

/**
 * The cached answer to a page request, or undefined when there is none.
 *
 * A deep link to a schedule entry gets a redirect to `/app/schedule?id=…` instead of the cached
 * schedule shell: served under the `[[...id]]` address, the shell's RSC tree does not match the
 * route, and the router falls over (the offline schedule deep-link hotfix).
 */
async function cachedDocumentFor(url: URL): Promise<Response | undefined> {
  const cleanPath = getCleanAppPath(url.pathname);
  if (cleanPath.startsWith('/app/schedule/') && cleanPath !== '/app/schedule/') {
    const id = cleanPath.replace('/app/schedule/', '');
    return new Response(
      `<!DOCTYPE html><html><head><meta http-equiv="refresh" content="0; url=/app/schedule?id=${id}"></head><body>Redirecting...</body></html>`,
      {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      },
    );
  }
  return matchCachedPage(url.toString());
}

/**
 * Whether an RSC request asks for the page its client was showing when it sent the request, like
 * a `router.replace` that only changes the query or a `router.refresh`.
 *
 * The referrer is fixed when the page calls `fetch()`. The client's current URL is not: on a
 * navigation the router commits the new URL while this request is still on its way, so reading
 * it here can mistake a navigation to another page for a same-page update.
 */
async function isRequestForCurrentPage(
  request: Request,
  clientId: string,
  url: URL,
): Promise<boolean> {
  let pageUrl = request.referrer;
  if (pageUrl === '' || pageUrl === 'about:client') {
    if (clientId === '') return false;
    const client = await self.clients.get(clientId);
    if (client === undefined) return false;
    pageUrl = client.url;
  }
  return getCleanAppPath(new URL(pageUrl).pathname) === getCleanAppPath(url.pathname);
}

/** The proxy in front of the app answers these while the app itself is down. */
const isGatewayError = (response: Response): boolean => [502, 503, 504].includes(response.status);

async function offlineFallback(
  request: Request,
  url: URL,
  isAppMode: boolean,
  clientId = '',
): Promise<Response> {
  // PostHog Analytics: Fail silently (no cache lookup, no error logs)
  if (url.pathname.startsWith('/ingest/')) {
    return Response.error();
  }

  const isRsc =
    url.searchParams.has('_rsc') ||
    request.headers.has('RSC') ||
    request.headers.has('Next-Router-Prefetch');

  const isServerAction = request.headers.has('Next-Action');

  // Strategy A: Server Actions
  // A Server Action gets a network error. With `experimental.useOffline` the action does not
  // reject on it: Next waits for the connection and replays it, so the caller's promise stays
  // pending while offline. Anything that has to finish offline, like the logout, cannot await
  // a Server Action.
  if (isServerAction) {
    console.warn(`[SW] Server Action offline fallback for: ${url.pathname}`);
    return Response.error();
  }

  // Strategy D: RSC Stream (Flight Payload) Fallback
  if (isRsc) {
    // A prefetch never gets a cached payload. The cache holds navigation payloads only, and
    // Next answers a prefetch with another kind of response (its `Vary` names both prefetch
    // headers). Given a navigation payload, the router accepts its tree as the route tree, so a
    // parent shell, `/app/schedule` for `/app/schedule/<id>`, stays in its memory as that
    // route even after the connection returns. The empty 503 below makes it retry the prefetch
    // after ten seconds; a tap meanwhile is a navigation, which the cache answers.
    if (request.headers.has('Next-Router-Prefetch')) {
      return new Response('', { status: 503, statusText: 'Offline' });
    }

    const cachedRsc = await matchCachedRsc(
      url.toString(),
      request.headers.get('x-deployment-id') ?? undefined,
    );
    if (cachedRsc) return cachedRsc;

    // A request for the page already on screen stays a network error. With
    // `experimental.useOffline` the router then keeps the page as it is and retries once the
    // connection returns, which is right for a query update or a refresh. Loading the page as
    // a document instead would only reload what the user is looking at.
    if (await isRequestForCurrentPage(request, clientId, url)) {
      console.warn(`[SW] RSC Cache Miss for the current page: ${url.toString()}.`);
      return Response.error();
    }

    console.warn(`[SW] RSC Cache Miss for: ${url.toString()}. Answering 503.`);

    // Navigating to another page: an empty 503, not a network error and not a redirect.
    //
    // A redirect answers a request carrying `RSC: 1` with HTML, which the Flight client cannot
    // parse; the router then treats the prefetch as unresolved and re-issues it, so a single
    // cache miss turns into a retry loop.
    //
    // A network error is worse here: the router takes it as "offline", parks the navigation
    // until the connection returns and never falls back, so tapping a page that is not cached
    // left the app on its loading state.
    //
    // A non-OK response is what the router treats as "load this page the classic way": the
    // navigation turns into a document request, which this worker answers from the page cache
    // or with the offline page, and a prefetch is rejected with a ten-second backoff.
    // An empty body rather than none: the router reads `res.body` and treats a missing one as
    // a failed fetch, which would park the navigation again.
    return new Response('', { status: 503, statusText: 'Offline' });
  }

  // Strategy D: Map Tiles (Cross-Origin, Load-Balanced)
  // vectortiles0-4 are interchangeable, but precache uses vectortiles0.
  // Before the App Mode check below: MapLibre fetches its tiles from a web worker, whose client
  // is never in App Mode, and a tile looks the same in either design anyway.
  if (url.host.includes('geo.admin.ch')) {
    const normalizedUrl = normalizeTileUrl(url.toString());
    for (const cacheName of [CACHE_NAMES.MAP_TILES, CACHE_NAMES.MAP_TILES_BROWSED]) {
      const tileCache = await caches.open(cacheName);
      const cachedTile = await tileCache.match(normalizedUrl, { ignoreVary: true });
      if (cachedTile) {
        console.log(`[SW] Serving cached map tile/asset for: ${url.toString()}`);
        return cachedTile;
      }
    }
  }

  const isManifestOrIcon =
    url.pathname.endsWith('.webmanifest') ||
    url.pathname.endsWith('manifest.json') ||
    url.pathname.endsWith('.ico') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.svg');

  const isNextStaticAsset = url.pathname.startsWith('/_next/static/');

  if (!isAppMode && request.destination !== 'document' && !isManifestOrIcon && !isNextStaticAsset) {
    console.log(`[SW] Offline fallback skipped for non-document web request: ${url.pathname}`);
    return Response.error();
  }

  // Strategy B: Cached HTML Page
  if (request.destination === 'document') {
    const cachedPage = await cachedDocumentFor(url);
    if (cachedPage) return cachedPage;

    // Generic Offline Page (final fallback for documents)
    const offlineUrl = isAppMode ? '/~offline?app-mode=true' : '/~offline';

    // only in the cache of the pages: another one answers with the RSC payload of the same address
    const pagesCache = await caches.open(CACHE_NAMES.PAGES);
    const offlineFromPages =
      (await pagesCache.match(offlineUrl, { ignoreVary: true, ignoreSearch: true })) ??
      (await pagesCache.match('/~offline', { ignoreVary: true, ignoreSearch: true }));
    if (offlineFromPages) return offlineFromPages;

    console.warn(`[SW] Returning inline HTML offline fallback for document: ${url.toString()}`);
    return new Response(
      offlinePageHtml(await offlinePageLocale(url), isAppMode || isAppPage(url)),
      {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      },
    );
  }

  // Strategy C: Manifest & Assets (Non-Document Only)
  const isManifest =
    url.pathname.endsWith('.webmanifest') ||
    url.pathname.endsWith('manifest.json') ||
    url.pathname.endsWith('manifest.webmanifest');

  if (isManifest) {
    const cachedManifest =
      (await caches.match(request, { ignoreSearch: true, ignoreVary: true })) ??
      (await caches.match('/manifest.webmanifest', { ignoreSearch: true, ignoreVary: true }));
    if (cachedManifest) return cachedManifest;

    // The worker cannot read the PWA settings the real manifest is built from, so this stands
    // in for it with the name of this deployment. The konekta build renames that name in every
    // source file, this one included.
    return new Response(
      JSON.stringify({
        name: 'conveniat27',
        short_name: 'conveniat27',
        start_url: '/app/dashboard',
        display: 'standalone',
        background_color: '#090d16',
        theme_color: '#090d16',
        icons: [],
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/manifest+json; charset=utf-8' },
      },
    );
  }

  const isJs =
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.mjs') ||
    request.destination === 'script';
  const isCss = url.pathname.endsWith('.css') || request.destination === 'style';
  const isNextImage = url.pathname.startsWith('/_next/image');

  const jsCache = await caches.open(CACHE_NAMES.JS);
  const cssCache = await caches.open(CACHE_NAMES.CSS);
  const assetsCache = await caches.open(CACHE_NAMES.OFFLINE_ASSETS);

  const assetMatch =
    (await caches.match(request, { ignoreSearch: !isNextImage, ignoreVary: true })) ??
    (await jsCache.match(request, {
      ignoreSearch: true,
      ignoreVary: true,
    })) ??
    (await cssCache.match(request, {
      ignoreSearch: true,
      ignoreVary: true,
    })) ??
    (await assetsCache.match(request, {
      ignoreSearch: true,
      ignoreVary: true,
    }));

  if (assetMatch) {
    const contentType = assetMatch.headers.get('content-type') ?? '';
    if ((isJs || isCss) && contentType.includes('text/html')) {
      console.error(`[SW] Blocked HTML asset fallback for asset: ${url.toString()}`);
      return Response.error();
    }
    console.log(`[SW] Serving fallback for: ${url.toString()}`);
    return assetMatch;
  }

  // A script that cannot be had is a network error, never an empty script. An empty one loads
  // fine and fails later, when Turbopack finds no module factory in it, which the page takes for
  // a stale bundle. This also runs for a single dropped request on a working connection.
  if (isJs) {
    console.warn(`[SW] JS script asset unavailable, failing the request for: ${url.toString()}`);
    return Response.error();
  }

  if (isCss) {
    console.warn(
      `[SW] CSS stylesheet asset unavailable offline, serving safe fallback for: ${url.toString()}`,
    );
    return new Response('/* offline css fallback */', {
      status: 200,
      headers: { 'Content-Type': 'text/css; charset=utf-8' },
    });
  }

  console.error(`[SW] Fetch failed and no cache/fallback found for: ${url.toString()}`);
  return Response.error();
}

/** How long an App Mode page or RSC request may take before the cached copy is shown. */
const APP_MODE_NETWORK_TIMEOUT_MS = 3000;

/**
 * How long a request without a cached copy waits for a slow network before the offline page
 * answers. Wifi that is up but has no working uplink leaves a request open until the browser's
 * own timeout, which can be minutes.
 */
const APP_MODE_NETWORK_GIVE_UP_MS = 15_000;

const noop = (): void => {};

/**
 * Records a failed network request as "no answer" once a probe confirms it. An `AbortError` is
 * never one: whoever aborted the request decided that, not the network.
 */
function recordNetworkFailure(event: FetchEvent, error: unknown, requestStartedAt: number): void {
  if (error instanceof DOMException && error.name === 'AbortError') return;
  event.waitUntil(confirmNetworkFailure(requestStartedAt));
}

/** How long a request waits for the network before a cached copy answers. */
async function networkTimeout(usual: number): Promise<number> {
  return (await isNetworkUnreachable()) ? TIMEOUTS.UNREACHABLE_NETWORK : usual;
}

/**
 * Records "no answer" when a request whose page is already on screen stays unanswered for as
 * long as it would have been waited for, so the offline banner shows as it does without a copy.
 */
async function watchForAnswer(fromNetwork: Promise<unknown>, usual: number): Promise<void> {
  const startedAt = Date.now();
  const waitMs = await networkTimeout(usual);
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const slowNetwork = new Promise<'slow'>((resolve) => {
    timeoutId = setTimeout(() => resolve('slow'), waitMs);
  });
  const first = await Promise.race([fromNetwork.then(noop, noop), slowNetwork]);
  clearTimeout(timeoutId);
  if (first === 'slow') await markNetworkUnreachable(startedAt);
}

/**
 * Stores an App Mode page or RSC payload for offline use. RSC payloads are buffered and stored
 * without `Vary`, so later lookups match regardless of the request headers.
 *
 * @param isOutdated whether somebody logged in or out since the page was requested
 * @returns whether it was stored; one that failed to render or is of another build is not
 */
async function storeAppModeResponse(
  response: Response,
  url: URL,
  isRsc: boolean,
  isOutdated: () => boolean,
): Promise<boolean> {
  try {
    if (await isFailedRender(response)) {
      console.warn(`[SW] Not saving ${url.pathname}, it failed to render on the server`);
      return false;
    }
    const cache = await caches.open(isRsc ? CACHE_NAMES.RSC : CACHE_NAMES.PAGES);
    if (!isRsc) {
      if (!isOfOwnBuild(await response.clone().text()) || isOutdated()) return false;
      await cache.put(url.toString(), response);
      return true;
    }
    const buffer = await response.arrayBuffer();
    const cleanHeaders = new Headers(response.headers);
    cleanHeaders.delete('Vary');
    await cache.put(
      url.toString(),
      new Response(buffer, {
        status: response.status,
        statusText: response.statusText,
        headers: cleanHeaders,
      }),
    );
    return true;
  } catch (error) {
    console.warn('[SW] App Mode cache write failed:', error);
    return false;
  }
}

async function router(event: FetchEvent, serwist: Serwist): Promise<Response> {
  const url = new URL(event.request.url);
  const isNavigation = event.request.mode === 'navigate';
  const isRsc =
    url.searchParams.has('_rsc') ||
    event.request.headers.has('RSC') ||
    event.request.headers.has('Next-Router-Prefetch');
  const isDocument = event.request.destination === 'document';

  let requestToHandle = event.request;

  // 1. App Mode Logic
  // We must ensure the App Mode is initialized for ALL requests when the SW wakes up,
  // otherwise subresource requests (like CSS chunks during client-side navigation)
  // will incorrectly evaluate isAppModeClient as false and be blocked from offline fallback.
  await ensureAppModeInitialized();

  const isAppModeClient =
    (event.clientId !== '' && isClientInAppMode(event.clientId)) ||
    (event.resultingClientId !== '' && isClientInAppMode(event.resultingClientId));

  // Detect native app WebView via User-Agent (same predicate as design-rewrite-proxy.ts).
  // This is the most reliable signal: the WebView ALWAYS sends its brand marker in the UA,
  // regardless of SW state, client ID tracking, or query params.
  const userAgent = event.request.headers.get('user-agent') ?? '';
  const isNativeAppWebView = isNativeAppUserAgent(userAgent);

  // Synchronously register resultingClientId during navigation if in App Mode
  if (isNavigation) {
    const hasAppModeParameter = url.searchParams.get('app-mode') === 'true';
    if (
      (hasAppModeParameter || isNativeAppWebView || isAppModeClient) &&
      event.resultingClientId !== ''
    ) {
      addAppModeClient(event.resultingClientId);
    }

    event.waitUntil(
      (async (): Promise<void> => {
        const hasAppModeParameter_ = url.searchParams.get('app-mode') === 'true';
        if (
          (hasAppModeParameter_ ||
            isNativeAppWebView ||
            (event.clientId !== '' && isClientInAppMode(event.clientId))) &&
          event.resultingClientId !== ''
        ) {
          addAppModeClient(event.resultingClientId);
          await persistAppModeClients();
        }
      })(),
    );
  }

  // The native app on Android adds `network=unvalidated` to its start URL when the system did not
  // reach the internet through the current network (see `network-reachability.ts`). Read before
  // the first request waits for anything: on wifi without an uplink that saves the full timeout
  // of the first page.
  if (isNavigation && url.searchParams.get('network') === 'unvalidated') {
    await markNetworkUnreachable();
  }

  // 2. Targeted Injection (Header Strategy)
  // App Mode travels as a header, never as a query param. Only documents and RSC requests
  // get it: API requests never reach the router, handleFetchEvent leaves them to the browser.
  const hasAppModeParameter = url.searchParams.get('app-mode') === 'true';
  const isAppMode = hasAppModeParameter || isAppModeClient || isNativeAppWebView;

  if (url.origin === self.location.origin && isAppMode) {
    console.log(`[SW] App Mode Detected for ${url.pathname}. Injecting Header.`);

    if (isDocument || isRsc) {
      requestToHandle = new Request(event.request, {
        headers: {
          ...Object.fromEntries(event.request.headers),
          [DesignModeTriggers.HEADER_IMPLICIT]: 'true',
        },
      });
    }
  }
  if (url.origin !== self.location.origin) {
    // Cross-Origin (e.g. Map Tiles) - No Injection
    // console.log(`[SW] Cross-Origin request: ${url.origin}`);
  }

  // A Flight answer comes from the server or from this worker's RSC cache, which checks its build,
  // never from the browser's HTTP cache. Next.js sends prefetch answers with
  // `s-maxage=900, stale-while-revalidate=…`; a browser ignores `s-maxage` and keeps the answer
  // as stale-but-usable for up to a day. Its URL is the same in every build (`_rsc` hashes the
  // router headers, not `x-deployment-id`, which `Vary` does not name either), so after a release
  // the HTTP cache handed the previous build's prefetches to the new pages, decoding them ran that
  // build's chunks, and Turbopack kept their module factories: "Module … was instantiated because
  // it was required from module …, but the module factory is not available" (7 Nov 2026, v1.53.2).
  // Upstream: vercel/next.js#99726.
  if (isRsc && url.origin === self.location.origin) {
    requestToHandle = new Request(requestToHandle, { cache: 'no-store' });
  }

  try {
    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;

    // Fast-path offline fallback for documents and RSC requests when network is off
    if (isOffline) {
      console.log(`[SW] Fast Offline Fallback for ${url.pathname}`);
      return offlineFallback(event.request, url, isAppMode, event.clientId);
    }

    // If we are in App Mode and requesting a Document or RSC payload, bypass Serwist's
    // automatic precache which might contain Web Mode versions. Do a manual network-first fetch.
    //
    // Camp wifi is often slow rather than down. When the network has not answered after
    // APP_MODE_NETWORK_TIMEOUT_MS, the cached copy is served, but the request keeps running and
    // refreshes the cache when it lands; aborting it meant a slow network never refreshed
    // anything. Without a cached copy there is nothing better to show, so the worker keeps
    // waiting for the network, up to APP_MODE_NETWORK_GIVE_UP_MS, instead of giving up on a page
    // that would have arrived. Once a request went unanswered, the next ones wait only briefly
    // (see network-reachability.ts).
    //
    // An app start does not wait at all when it has a copy it can trust (see saved-start.ts).
    // WebKit names no page for a navigation, so the app's start is not recognised as App Mode
    // there; the copy itself then says whether it is the app's.
    const isAppStart =
      isDocument && isStartDocument(url) && (isAppMode || event.resultingClientId === '');
    if (isAppStart || (isAppMode && (isDocument || isRsc))) {
      // Only pages and navigation payloads are cached. A prefetch response (a route tree or a
      // single segment) is not one the router can use for a navigation.
      const isPrefetch = event.request.headers.has('Next-Router-Prefetch');

      const startedAt = Date.now();
      const generation = sessionGeneration;
      const fromNetwork = fetch(requestToHandle).then(
        (networkResponse) => {
          event.waitUntil(markNetworkReachable());
          // the cached page or our offline page, both of which lead on, not the proxy's error page
          if (isDocument && isGatewayError(networkResponse)) {
            throw new Error(`The server is down: HTTP ${networkResponse.status}`);
          }
          if (isRsc) {
            event.waitUntil(
              reportSkewRefusal(event.request, networkResponse, event.clientId, url.pathname),
            );
          }
          if (networkResponse.ok && !isPrefetch) {
            // a page requested before a login or logout is the previous user's
            const isOutdated = (): boolean => generation !== sessionGeneration;
            const stored = storeAppModeResponse(networkResponse.clone(), url, isRsc, isOutdated);
            event.waitUntil(
              isDocument
                ? stored.then((isStored) => (isStored ? trustSavedStart(url) : undefined))
                : stored,
            );
          }
          return networkResponse;
        },
        (error: unknown) => {
          recordNetworkFailure(event, error, startedAt);
          throw error;
        },
      );

      /** Lets the network's answer for a page shown from its copy finish and checks its build. */
      const checkWhenAnswered = (shown: Response): void => {
        const cachedCopy = shown.clone();
        // looked up now, before the page can navigate away from this path
        const page = servedPage(event.resultingClientId, url.pathname);
        event.waitUntil(
          fromNetwork.then(
            (late) => reportStaleBuildPage(cachedCopy, late, page, url.pathname, startedAt),
            noop,
          ),
        );
      };

      const savedStart = isAppStart ? await savedStartFor(event.request, url) : undefined;
      if (savedStart !== undefined) {
        checkWhenAnswered(savedStart);
        event.waitUntil(noteSavedStart(event.resultingClientId, url));
        event.waitUntil(watchForAnswer(fromNetwork, APP_MODE_NETWORK_TIMEOUT_MS));
        return savedStart;
      }

      const waitMs = await networkTimeout(APP_MODE_NETWORK_TIMEOUT_MS);
      let timeoutId: ReturnType<typeof setTimeout> | undefined;
      const slowNetwork = new Promise<'slow'>((resolve) => {
        timeoutId = setTimeout(() => resolve('slow'), waitMs);
      });

      try {
        const first = await Promise.race([fromNetwork, slowNetwork]);
        clearTimeout(timeoutId);
        if (first !== 'slow') return isRsc ? sanitizeRscResponse(first) : first;
        event.waitUntil(markNetworkUnreachable(startedAt));

        // A prefetch blocks nobody, so it waits for the network rather than getting a cached
        // navigation payload in a shape it does not expect.
        let cached: Response | undefined;
        if (!isPrefetch) {
          cached = isRsc
            ? await matchCachedRsc(
                url.toString(),
                event.request.headers.get('x-deployment-id') ?? undefined,
              )
            : await cachedDocumentFor(url);
        }
        if (cached) {
          console.log(`[SW] Slow network for ${url.pathname}, serving the cached copy meanwhile`);
          if (isRsc) {
            event.waitUntil(fromNetwork.then(noop, noop));
          } else {
            checkWhenAnswered(cached);
          }
          return cached;
        }

        const givingUp = new Promise<'give-up'>((resolve) => {
          timeoutId = setTimeout(() => resolve('give-up'), APP_MODE_NETWORK_GIVE_UP_MS - waitMs);
        });
        const late = await Promise.race([fromNetwork, givingUp]);
        clearTimeout(timeoutId);
        if (late === 'give-up') {
          console.warn(`[SW] No answer for ${url.pathname}, answering with the offline fallback`);
          event.waitUntil(fromNetwork.then(noop, noop));
          return offlineFallback(event.request, url, isAppMode, event.clientId);
        }
        return isRsc ? sanitizeRscResponse(late) : late;
      } catch (error) {
        clearTimeout(timeoutId);
        console.warn(
          `[SW] App Mode fetch failed for ${url.pathname}, bailing to offline fallback`,
          error,
        );
        return offlineFallback(event.request, url, isAppMode, event.clientId);
      }
    }

    // Files under /_next/static/ carry a content hash in their name, so any cached copy is the
    // right one. Serwist's routes each look in one cache and then ask the network; a chunk the
    // offline download stored in another cache was fetched again, and on wifi without an uplink
    // that request never ended: a cached page from an earlier build waited for it forever.
    if (url.origin === self.location.origin && url.pathname.startsWith('/_next/static/')) {
      const cachedAsset = await caches.match(event.request, {
        ignoreSearch: true,
        ignoreVary: true,
      });
      if (cachedAsset) return cachedAsset;
    }

    // 3. Serwist Strategies
    const response = await serwist.handleRequest({
      request: requestToHandle,
      event,
    });

    if (response) {
      if (!response.ok && response.status === 504) {
        console.warn(`[SW] Serwist returned 504 for ${url.pathname}, bailing to offline fallback`);
        return offlineFallback(event.request, url, isAppMode, event.clientId);
      }

      if (isRsc) {
        return sanitizeRscResponse(response);
      }

      if (response.status === 404 && requestToHandle.destination === 'image') {
        event.waitUntil(logImage404ToPostHog(requestToHandle.url, event.clientId));
      }

      return response;
    }

    const networkResponse = await fetch(requestToHandle);

    const isJsAsset = url.pathname.endsWith('.js') || url.pathname.endsWith('.mjs');
    const isCssAsset = url.pathname.endsWith('.css') || requestToHandle.destination === 'style';
    const contentType = networkResponse.headers.get('content-type') ?? '';

    // Prevent Next.js 404/5xx HTML pages from being parsed as scripts or stylesheets
    if (!networkResponse.ok && (isJsAsset || isCssAsset) && contentType.includes('text/html')) {
      console.error(
        `[SW] Blocked HTML response for asset fetch: ${requestToHandle.url} (Status: ${networkResponse.status})`,
      );
      return Response.error(); // Trigger Next.js chunk-load error handling cleanly
    }

    if (networkResponse.status === 404 && requestToHandle.destination === 'image') {
      event.waitUntil(logImage404ToPostHog(requestToHandle.url, event.clientId));
    }

    return networkResponse;
  } catch (error) {
    if (error instanceof Error) {
      console.debug(`[SW] Network/MW failed for ${url.pathname}`, error);
    }
    return offlineFallback(event.request, url, isAppMode, event.clientId);
  }
}

/**
 * Counts how often the cached session was thrown away. A session request may now outlive the
 * answer it gave (see the session check below); when it lands after a logout, writing it would
 * sign the previous user back in on this phone as far as the offline UI is concerned.
 */
let sessionGeneration = 0;

/** Drops the cached session, and any session answer still on its way in. */
export async function forgetCachedSession(): Promise<void> {
  sessionGeneration++;
  await Promise.all([
    caches.delete(CACHE_NAMES.AUTH_SESSION),
    distrustSavedStart(),
    forgetSavedPages(),
  ]);
}

/** Keeps the session of a logged-in user for offline use and forgets it on a logout. */
async function rememberSession(
  request: Request,
  networkResponse: Response,
  generation: number,
): Promise<void> {
  if (generation !== sessionGeneration) return;
  if (networkResponse.ok) {
    try {
      const sessionData = (await networkResponse.clone().json()) as { user?: unknown };
      if (generation !== sessionGeneration) return;
      if (sessionData.user !== undefined && sessionData.user !== null) {
        const authCache = await caches.open(CACHE_NAMES.AUTH_SESSION);
        await authCache.put(request, networkResponse.clone());
      } else {
        await caches.delete(CACHE_NAMES.AUTH_SESSION);
      }
    } catch {
      await caches.delete(CACHE_NAMES.AUTH_SESSION);
    }
  } else if (networkResponse.status === 401 || networkResponse.status === 403) {
    await caches.delete(CACHE_NAMES.AUTH_SESSION);
  }
}

/**
 * The cached session of the user logged in on this device, with its expiry moved 30 days ahead
 * so the next-auth client does not log them out while offline. Undefined when nobody is.
 */
async function cachedSessionFor(request: Request): Promise<Response | undefined> {
  const authCache = await caches.open(CACHE_NAMES.AUTH_SESSION);
  const cachedSession =
    (await authCache.match(request, { ignoreSearch: true, ignoreVary: true })) ??
    (await authCache.match('/api/auth/session', { ignoreSearch: true, ignoreVary: true })) ??
    (await caches.match('/api/auth/session', { ignoreSearch: true, ignoreVary: true }));
  if (!cachedSession) return undefined;

  try {
    const sessionData = (await cachedSession.clone().json()) as {
      expires?: string;
      user?: unknown;
      [key: string]: unknown;
    };
    if (sessionData.user === undefined || sessionData.user === null) return undefined;
    sessionData.expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    return new Response(JSON.stringify(sessionData), {
      status: 200,
      headers: { 'Content-Type': 'application/json', [ANSWERED_BY_SERVICE_WORKER_HEADER]: '1' },
    });
  } catch {
    const headers = new Headers(cachedSession.headers);
    headers.set(ANSWERED_BY_SERVICE_WORKER_HEADER, '1');
    return new Response(cachedSession.body, { status: cachedSession.status, headers });
  }
}

/**
 * The admin panel, and the concept pages: what stands there is for one person or guest and ends
 * when their access does.
 */
const isPageWithoutWorker = (path: string): boolean =>
  path.startsWith('/admin') || /^\/konzepte(?:\/|$)/.test(path);

/**
 * A script or style one of those pages asks for. The precache lacks the ones only they load, see
 * `online-only-files.ts`, and the caches the router would put them in never let go of them.
 */
const isFileOfPageWithoutWorker = (request: Request, path: string): boolean =>
  path.startsWith('/_next/static/') &&
  URL.canParse(request.referrer) &&
  isPageWithoutWorker(new URL(request.referrer).pathname);

export const handleFetchEvent =
  (serwist: Serwist): ((event: FetchEvent) => void) =>
  (event: FetchEvent): void => {
    const url = new URL(event.request.url);

    const isPreviewRequest =
      isDraftMode(event.request.headers.get('cookie')) ||
      url.searchParams.get('preview') === 'true';

    // Match on the path Next.js routes: it answers `//api/users` with a 308 to `/api/users`,
    // so the raw path would slip past the API bypass and into the runtime caches.
    const routedPath = url.pathname.replaceAll(/\/{2,}/g, '/');
    const isAuthRequest = routedPath.startsWith('/api/auth/');
    // The callback of a login in the native app redirects to the app's own URL scheme. Brave refuses
    // that to a worker's fetch (ERR_UNSAFE_REDIRECT) and follows it only for the page itself.
    const isLoginCallback = routedPath.startsWith('/api/auth/callback/');
    const isIngestRequest = routedPath.startsWith('/ingest');
    const isTrpcRequest = routedPath.startsWith('/api/trpc/');
    // Auth and tRPC are the only API routes with an offline answer below. For every other
    // one the worker could only forward the network response, and forwarding a stream is
    // harmful: Firefox terminates a worker 30 s after its last event and cuts the body it is
    // still relaying, which surfaced as "Error in input stream" on the NDJSON admin endpoints
    // and drops the chat EventSource every 30 s.
    // The same goes for the one tRPC call that is slow by design: the server lets a submitted
    // image wait for its turn, longer than the timeout below allows.
    const isSubmittedImage = isTrpcRequest && routedPath.includes('upload.completeUserUpload');
    const isApiWithoutOfflineStrategy =
      isSubmittedImage || (routedPath.startsWith('/api/') && !isAuthRequest && !isTrpcRequest);

    // The exception to the rule above: these are small, and people need them without a connection.
    if (event.request.method === 'GET' && isOfflineFile(url)) {
      event.respondWith(
        offlineFiles
          .handle({ event, request: event.request })
          .catch(() => offlineFallback(event.request, url, true)),
      );
      return;
    }

    // avoid the service worker for admin panel and concept pages with their files, ingest, login
    // callbacks and plain API requests
    if (
      isPageWithoutWorker(routedPath) ||
      isFileOfPageWithoutWorker(event.request, routedPath) ||
      isIngestRequest ||
      isLoginCallback ||
      isApiWithoutOfflineStrategy
    ) {
      return;
    }

    // The only HEAD request the app sends is the Next.js router asking whether the network is
    // back (`experimental.useOffline`). A cached answer tells it yes while the device is still
    // offline, so it retries the failed navigation or prefetch at once, fails, and asks again
    // in a tight loop. It has to reach the network, and its empty body must never be stored as
    // the page's RSC payload.
    if (event.request.method === 'HEAD') {
      return;
    }

    if (
      isAuthRequest &&
      (url.pathname.includes('/auth/signout') || url.pathname.includes('/auth/signin'))
    ) {
      event.waitUntil(forgetCachedSession());
    }

    if (isAuthRequest && url.pathname.endsWith('/session')) {
      event.respondWith(
        (async (): Promise<Response> => {
          // A hanging connection (a captive portal, a weak camp wifi) kept this request open
          // until the entrypoint gave up and showed the login screen to a logged-in user, on a
          // network where the Cevi.DB login cannot complete either. After SESSION_FETCH the
          // cached session answers instead, but only for a user who has one, and the request is
          // never aborted: it may carry a rotated session cookie, and its answer refreshes the
          // cache when it lands.
          const generation = sessionGeneration;
          const startedAt = Date.now();
          const fromNetwork = fetch(event.request).then(
            async (networkResponse) => {
              event.waitUntil(markNetworkReachable());
              // says nothing about the session, so the cached one answers
              if (networkResponse.status >= 500) {
                throw new Error(`No session answer: HTTP ${networkResponse.status}`);
              }
              await rememberSession(event.request, networkResponse, generation);
              return networkResponse;
            },
            (error: unknown) => {
              recordNetworkFailure(event, error, startedAt);
              throw error;
            },
          );

          if (mayUseSavedSession(event.request, event.clientId)) {
            const savedSession = await cachedSessionFor(event.request);
            if (savedSession) {
              event.waitUntil(watchForAnswer(fromNetwork, TIMEOUTS.SESSION_FETCH));
              event.waitUntil(fromNetwork.then(noop, noop));
              return savedSession;
            }
          }

          const waitMs = await networkTimeout(TIMEOUTS.SESSION_FETCH);
          let timeoutId: ReturnType<typeof setTimeout> | undefined;
          const slowNetwork = new Promise<'slow'>((resolve) => {
            timeoutId = setTimeout(() => resolve('slow'), waitMs);
          });

          try {
            const first = await Promise.race([fromNetwork, slowNetwork]);
            clearTimeout(timeoutId);
            if (first !== 'slow') return first;
            event.waitUntil(markNetworkUnreachable(startedAt));

            const cachedSession = await cachedSessionFor(event.request);
            if (cachedSession) {
              event.waitUntil(fromNetwork.catch(() => {}));
              return cachedSession;
            }
            return await fromNetwork;
          } catch {
            clearTimeout(timeoutId);
            const cachedSession = await cachedSessionFor(event.request);
            if (cachedSession) return cachedSession;

            // No cached session: answer what next-auth answers for nobody, `null`. This used to
            // invent an "Offline User", which showed up by that name in the UI, filled forms
            // with a made-up email address and made a logged-out phone look logged in. A user
            // who was logged in has their real session cached above, so this only reaches
            // devices without one.
            return new Response('null', {
              status: 200,
              headers: {
                'Content-Type': 'application/json',
                [ANSWERED_BY_SERVICE_WORKER_HEADER]: '1',
              },
            });
          }
        })(),
      );
      return;
    }

    // Proxy bypass: We still want the SW to intercept these to provide the automatic
    // HTML retry wrapper on connection drops, but we skip cache lookup strategies.
    //
    // `/api/auth/csrf` deliberately takes this path rather than a fallback of its own. It used
    // to answer an unreachable network with a made-up `offline-csrf-token`. That changed
    // nothing: next-auth's `getCsrfToken()` already turns a failed fetch into an empty token,
    // and the server rejects an empty token and a made-up one alike with `MissingCSRF`. It only
    // hid that the request had failed.
    const bypassSWProxy = isPreviewRequest || isAuthRequest || isTrpcRequest;

    if (bypassSWProxy) {
      event.respondWith(
        (async (): Promise<Response> => {
          const controller = isTrpcRequest ? new AbortController() : undefined;
          const timeoutId = controller ? setTimeout(() => controller.abort(), 10_000) : undefined;
          const startedAt = Date.now();

          try {
            const response = await fetch(
              controller
                ? new Request(event.request, { signal: controller.signal })
                : event.request,
            );
            if (timeoutId) clearTimeout(timeoutId);
            event.waitUntil(markNetworkReachable());
            return response;
          } catch (error) {
            if (timeoutId) clearTimeout(timeoutId);
            // our own timeout is an unanswered request, the page's abort is not
            if (controller?.signal.aborted === true) {
              event.waitUntil(markNetworkUnreachable(startedAt));
            } else {
              recordNetworkFailure(event, error, startedAt);
            }

            const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
            if (isOffline && isTrpcRequest) {
              console.debug(`[SW] bypass fetch failed (expected offline): ${url.href}`);
            } else {
              console.warn(`[SW] bypass fetch failed or timed out: ${url.href}`, error);
            }

            // For tRPC requests, return standard Response.error() so TanStack Query treats it as a
            // network error (offline) and loads from IndexedDB/query cache instead of failing with 503.
            if (isTrpcRequest) {
              return Response.error();
            }

            if (event.request.mode === 'navigate') {
              return new Response(reconnectingPageHtml(await offlinePageLocale(url)), {
                status: 503,
                headers: { 'Content-Type': 'text/html; charset=utf-8' },
              });
            }

            return Response.error();
          }
        })(),
      );
      return;
    }

    event.respondWith(
      router(event, serwist).catch((criticalError: unknown) => {
        console.error(`[SW] Critical Error while Fetching ${event.request.url}:`, criticalError);
        return offlineFallback(event.request, url, false, event.clientId);
      }),
    );
  };
