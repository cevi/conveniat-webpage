import { CACHE_NAMES } from '@/features/service-worker/constants';

/**
 * CONFIGURATION
 * Map specific route prefixes to their "Offline Shell" RSC representation.
 * This allows O(1) fallback lookups without scanning the cache.
 *
 * Note: Schedule pages are now fully client-side rendered and don't need
 * a separate offline shell - the main page works offline via tRPC cache.
 *
 * The emergency page is left out on purpose: in place of the page that practises the alarm it
 * would show the slider that raises a real one.
 */
const RSC_SHELL_MAPPINGS: Record<string, string> = {
  '/app/schedule': '/app/schedule',
  '/app/chat': '/app/chat',
  '/app/forum': '/app/forum',
  '/app/helper-portal': '/app/helper-portal',
  '/app/map': '/app/map',
  '/app/dashboard': '/app/dashboard',
  '/app/settings': '/app/settings',
  '/app/story': '/app/story',
  '/app/challenges': '/app/challenges',
  '/app/announcement-preview': '/app/dashboard',
};

/**
 * Placeholder chat id used to prefetch a generic shell for the `/app/chat/[chatId]` routes.
 * Those routes are fully client rendered, so the server payload is identical for every chat.
 */
export const OFFLINE_CHAT_SHELL_ID = '00000000-0000-4000-8000-000000000000';

const UUID_SEGMENT = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

/**
 * Routes whose rendered output does not depend on the dynamic segment because the page is
 * fully client rendered and reads the id from the URL (see `ChatIdProvider`). A cached
 * payload for one instance may therefore be replayed for any other instance of the pattern.
 *
 * `:uuid` only matches UUID shaped segments so that static siblings such as `/app/chat/new`
 * are never mistaken for a chat id.
 */
const REPLAYABLE_ROUTE_PATTERNS = [
  '/app/chat/:uuid',
  '/app/chat/:uuid/details',
  '/app/forum/:uuid',
] as const;

function matchesRoutePattern(path: string, pattern: string): boolean {
  const pathSegments = path.split('/');
  const patternSegments = pattern.split('/');
  if (pathSegments.length !== patternSegments.length) return false;

  return patternSegments.every((patternSegment, index) => {
    const pathSegment = pathSegments[index] ?? '';
    if (patternSegment === ':uuid') return UUID_SEGMENT.test(pathSegment);
    return patternSegment === pathSegment;
  });
}

/**
 * Finds the replayable route pattern a path belongs to, if any.
 */
export function findReplayableRoutePattern(path: string): string | undefined {
  return REPLAYABLE_ROUTE_PATTERNS.find((pattern) => matchesRoutePattern(path, pattern));
}

/**
 * Finds a cached entry for a *different* instance of the same replayable route pattern,
 * e.g. `/app/chat/<a>/details` when `/app/chat/<b>/details` was requested.
 */
export function findReplayableSiblingKey(
  keys: readonly Request[],
  cleanPath: string,
): Request | undefined {
  const pattern = findReplayableRoutePattern(cleanPath);
  if (pattern === undefined) return undefined;

  return keys.find((request) => {
    const keyPath = getCleanAppPath(new URL(request.url).pathname);
    return keyPath !== cleanPath && matchesRoutePattern(keyPath, pattern);
  });
}

export function getCleanAppPath(pathname: string): string {
  let clean = pathname;
  const appIndex = clean.indexOf('/app/');
  if (appIndex !== -1) {
    clean = clean.slice(appIndex);
  } else if (clean.endsWith('/app')) {
    clean = '/app';
  }
  if (clean.length > 1 && clean.endsWith('/')) {
    clean = clean.slice(0, -1);
  }
  return clean;
}

/**
 * The address the offline download stores the payload of a page under: `_rsc` without a value. Such
 * a payload holds the whole page, so it fits a request with any hash, see `hasNeededSegments`.
 */
function getNormalizedRscUrl(url: string): string {
  const urlObject = new URL(url);
  // We explicitly set the value to empty string to match the write-strategy
  urlObject.searchParams.set('_rsc', '');
  // Returns: https://.../path?param=val&_rsc
  return urlObject.toString().replace('_rsc=', '_rsc');
}

/**
 * Ensures the response is clean for the client (removes Vary header).
 *
 * A redirected response is passed on as it is: a copy is a new response that has not been
 * redirected, and the router learns of a redirect only from `redirected` and `url`. Without them
 * a link to `/de/kontakt` shows the page at `/de/kontakt` instead of moving to `/kontakt`.
 */
export function sanitizeRscResponse(response: Response): Response {
  // Optimization: If headers are already clean, don't clone
  if (!response.headers.has('Vary') || response.redirected) return response;

  const newHeaders = new Headers(response.headers);
  newHeaders.delete('Vary');

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders,
  });
}

const rscHash = (url: string): string => new URL(url).searchParams.get('_rsc') ?? '';

/**
 * Whether a cached RSC response has all the segments a request needs.
 *
 * The router sends its state along, and the answer holds only the segments missing in that state.
 * `_rsc` is a hash of the state, so an answer fits a request with the same hash. The offline
 * download sends no state and stores the whole page under an `_rsc` without a value, which fits
 * any request. From any other answer segments are missing: the router asks for them without end,
 * and the tap seems to do nothing.
 */
const hasNeededSegments = (cached: Request, requestedUrl: string): boolean =>
  ['', rscHash(requestedUrl)].includes(rscHash(cached.url));

/**
 * Robustly attempts to find a cached RSC response using O(1) lookups and fallback matching.
 *
 * Without a match the router loads the page as a document.
 *
 * With `clientDeploymentId`, the `x-deployment-id` the page sent, an entry another build wrote is
 * no match. The router reads a payload before it compares builds, and reading it runs the chunks
 * of that build in the page (see `@/proxy/deployment-skew-proxy`). The cache holds such entries
 * while the worker of the previous build still controls a page of the new one, and when the
 * offline download fetched a page from the other replica during a rollout.
 */
export async function matchCachedRsc(
  originalUrl: string,
  clientDeploymentId?: string,
): Promise<Response | undefined> {
  const usable = (match: Response | undefined): Response | undefined => {
    if (match === undefined) return undefined;
    if (
      clientDeploymentId !== undefined &&
      match.headers.get('x-nextjs-deployment-id') !== clientDeploymentId
    ) {
      return undefined;
    }
    return sanitizeRscResponse(match);
  };
  const rscCache = await caches.open(CACHE_NAMES.RSC);
  const urlObject = new URL(originalUrl);
  const cleanPath = getCleanAppPath(urlObject.pathname);

  // 1. Try Exact Match (Fastest)
  const exactMatch = usable(await rscCache.match(originalUrl, { ignoreVary: true }));
  if (exactMatch) return exactMatch;

  // 2. Try Normalized Match (Standard Strategy)
  const normalizedUrl = getNormalizedRscUrl(originalUrl);
  const normalizedMatch = usable(await rscCache.match(normalizedUrl, { ignoreVary: true }));
  if (normalizedMatch) return normalizedMatch;

  // 3. Try Clean URL Match without query parameters (except _rsc)
  const cleanRscUrl = `${urlObject.origin}${cleanPath}?_rsc`;
  const cleanRscMatch = usable(await rscCache.match(cleanRscUrl, { ignoreVary: true }));
  if (cleanRscMatch) return cleanRscMatch;

  // 4. Exact Pathname Match across cached keys
  const cachedKeys = await rscCache.keys();
  const keys = cachedKeys.filter((request) => hasNeededSegments(request, originalUrl));
  const matchingKey = keys.find((request) => {
    const keyPath = getCleanAppPath(new URL(request.url).pathname);
    return keyPath === cleanPath;
  });

  if (matchingKey) {
    console.log(`[SW] RSC Pathname Hit for: ${originalUrl} -> ${matchingKey.url}`);
    const pathnameMatch = usable(await rscCache.match(matchingKey, { ignoreVary: true }));
    if (pathnameMatch) return pathnameMatch;
  }

  // 5. Replayable Dynamic Route Shell (e.g. /app/chat/<a>/details -> /app/chat/<b>/details).
  // Must run before the parent shell fallback, which would otherwise answer a chat details
  // request with the chat overview payload and render the wrong page.
  const siblingKey = findReplayableSiblingKey(keys, cleanPath);
  if (siblingKey) {
    console.log(`[SW] RSC Route Shell Hit for: ${originalUrl} -> ${siblingKey.url}`);
    const siblingMatch = usable(await rscCache.match(siblingKey, { ignoreVary: true }));
    if (siblingMatch) return siblingMatch;
  }

  // 6. Parent Route Shell Fallback (e.g. /app/schedule/123 -> /app/schedule)
  const fallbackPrefix = Object.keys(RSC_SHELL_MAPPINGS).find(
    (prefix) => cleanPath === prefix || cleanPath.startsWith(prefix + '/'),
  );

  if (fallbackPrefix !== undefined && fallbackPrefix !== '') {
    const shellPath = RSC_SHELL_MAPPINGS[fallbackPrefix];
    if (shellPath !== undefined && shellPath !== '') {
      const shellKey = keys.find((request) => {
        const keyPath = getCleanAppPath(new URL(request.url).pathname);
        return keyPath === shellPath;
      });

      if (shellKey) {
        console.log(`[SW] RSC Parent Shell Hit for: ${originalUrl} -> ${shellKey.url}`);
        const shellMatch = usable(await rscCache.match(shellKey, { ignoreVary: true }));
        if (shellMatch) return shellMatch;
      }
    }
  }

  return undefined;
}
