import { CACHE_NAMES, TIMEOUTS } from '@/features/service-worker/constants';
import { ServiceWorkerMessages } from '@/utils/service-worker-messages';

declare const self: ServiceWorkerGlobalScope;

/**
 * Key in the `OFFLINE_STATUS` cache that holds the state while the network does not answer as it
 * should. Absolute for the reason given at `OFFLINE_ENABLED_FLAG`.
 */
const NETWORK_STATE_FLAG = '/network-unreachable';

/**
 * How the network answered last.
 *
 * Wifi without a working uplink, the usual case at camp, leaves `navigator.onLine` true and every
 * request open until it times out. If each request found that out on its own, a cold start would
 * pay the full wait once per document, session and RSC request, 12 s in all.
 *
 * - `slow`: a request waited for its full time. The following ones wait only briefly before the
 *   cache answers; their network requests keep running, and the next answer ends this state. The
 *   pages do not hear of it: a line that takes 4 s per answer works, and calling it offline would
 *   have every screen change back and forth with each answer.
 * - `unreachable`: a request got no answer at all within `TIMEOUTS.NO_ANSWER`. The pages are told,
 *   show the offline banner and hold their queries.
 *
 * Kept in the cache as well, since the browser stops an idle worker: a cold start on the same
 * dead wifi then waits briefly for its first document too, not the full timeout.
 */
type NetworkState = 'answering' | 'slow' | 'unreachable';

let state: NetworkState | undefined;
let loading: Promise<NetworkState> | undefined;

async function readPersisted(): Promise<NetworkState> {
  try {
    const cache = await caches.open(CACHE_NAMES.OFFLINE_STATUS);
    const persisted = await cache.match(NETWORK_STATE_FLAG);
    if (persisted === undefined) return 'answering';
    return (await persisted.text()) === 'unreachable' ? 'unreachable' : 'slow';
  } catch {
    return 'answering';
  }
}

async function persist(value: NetworkState): Promise<void> {
  try {
    const cache = await caches.open(CACHE_NAMES.OFFLINE_STATUS);
    await (value === 'answering'
      ? cache.delete(NETWORK_STATE_FLAG)
      : cache.put(NETWORK_STATE_FLAG, new Response(value)));
  } catch (error) {
    console.warn('[SW] Could not store the network state:', error);
  }
}

async function broadcast(reachable: boolean): Promise<void> {
  try {
    const clients = await self.clients.matchAll({ type: 'window' });
    for (const client of clients) {
      client.postMessage({
        type: ServiceWorkerMessages.NETWORK_STATUS,
        payload: { reachable },
      });
    }
  } catch (error) {
    console.warn('[SW] Could not report the network state to the pages:', error);
  }
}

async function currentState(): Promise<NetworkState> {
  if (state !== undefined) return state;
  loading ??= readPersisted();
  const persisted = await loading;
  // a request may have settled the state while the cache was read
  state ??= persisted;
  return state;
}

/** Whether a request should wait only briefly before the cache answers, see {@link NetworkState}. */
export async function isNetworkSlow(): Promise<boolean> {
  return (await currentState()) !== 'answering';
}

async function setState(next: NetworkState): Promise<void> {
  const previous = await currentState();
  state = next;
  if (previous === next) return;
  console.log(`[SW] Network state: ${next}`);
  const wasReachable = previous !== 'unreachable';
  const isReachable = next !== 'unreachable';
  await Promise.all([
    persist(next),
    wasReachable === isReachable ? undefined : broadcast(isReachable),
  ]);
}

/** When the network last answered in time; see `hasAnsweredSince`. */
let lastAnswerAt = 0;

/**
 * Whether the network has answered since a request went out. Such a request says nothing about the
 * network any more: it failed on a connection from the outage, which a phone resets when its wifi
 * comes back, after the network has already answered again.
 */
const hasAnsweredSince = (requestStartedAt: number): boolean => requestStartedAt < lastAnswerAt;

/** Ends the waits of `markRequestUnanswered`, so that they do not keep the worker alive. */
const waiting = new Set<() => void>();

/** Waits until the network answers in time, for at most this long. */
function waitForAnswer(limitMs: number): Promise<void> {
  return new Promise((resolve) => {
    const stop = (): void => {
      clearTimeout(timeoutId);
      waiting.delete(stop);
      resolve();
    };
    const timeoutId = setTimeout(stop, limitMs);
    waiting.add(stop);
  });
}

/** Records that the network does not answer at all. */
export async function markNetworkUnreachable(requestStartedAt: number = Date.now()): Promise<void> {
  if (hasAnsweredSince(requestStartedAt)) return;
  await setState('unreachable');
}

/**
 * Records that a request waited for its full time without an answer: the network is slow, and
 * unreachable once nothing has answered for `TIMEOUTS.NO_ANSWER` since the request went out.
 * Settles only then or with the next answer, so it goes into `waitUntil`.
 */
export async function markRequestUnanswered(requestStartedAt: number): Promise<void> {
  if (hasAnsweredSince(requestStartedAt)) return;
  if ((await currentState()) === 'answering') await setState('slow');
  // it may have answered while the state was read and stored
  if (hasAnsweredSince(requestStartedAt)) return;
  await waitForAnswer(requestStartedAt + TIMEOUTS.NO_ANSWER - Date.now());
  await markNetworkUnreachable(requestStartedAt);
}

/**
 * Records that the network answered a request, whatever the status. An answer that took longer
 * than `TIMEOUTS.NO_ANSWER` does not count: a tRPC request has given up by then, so the app cannot
 * work on such a line, and each of those answers would end the state the next request starts again.
 */
export async function markNetworkAnswered(requestStartedAt: number): Promise<void> {
  if (Date.now() - requestStartedAt > TIMEOUTS.NO_ANSWER) return;
  lastAnswerAt = Date.now();
  for (const stop of waiting) stop();
  await setState('answering');
}

let probing: Promise<boolean> | undefined;

/**
 * Asks the network once whether it answers, and records it when it does. Any HTTP status is an
 * answer. Resolves to whether the network answered.
 */
function probeNetwork(): Promise<boolean> {
  probing ??= (async (): Promise<boolean> => {
    const controller = new AbortController();
    const startedAt = Date.now();
    const timeoutId = setTimeout(() => controller.abort(), TIMEOUTS.NO_ANSWER);
    try {
      await fetch('/status', { cache: 'no-store', signal: controller.signal });
      await markNetworkAnswered(startedAt);
      return true;
    } catch {
      return false;
    } finally {
      clearTimeout(timeoutId);
      probing = undefined;
    }
  })();
  return probing;
}

/**
 * Records a request that failed without an answer, once the probe confirms it. One failed fetch
 * says little about the network: a single reset connection on a working one fails the same way,
 * and the offline banner then reaches every page. Only a request that hangs is evidence without a
 * second opinion, see `markRequestUnanswered`.
 */
export async function confirmNetworkFailure(requestStartedAt: number): Promise<void> {
  if (await probeNetwork()) return;
  await markNetworkUnreachable(requestStartedAt);
}

/**
 * Answers a page that asks for the state: one that just started and missed the earlier
 * broadcasts, or one that shows the offline banner and asks again from time to time. The answer
 * goes out first, so a page starting on a dead network shows the banner at once; then the
 * network is tried, and if it answers, every page hears so through the broadcast.
 */
export async function reportNetworkStatus(client: Client): Promise<void> {
  const isUnreachable = (await currentState()) === 'unreachable';
  client.postMessage({
    type: ServiceWorkerMessages.NETWORK_STATUS,
    payload: { reachable: !isUnreachable },
  });
  // without it, the state ends only with the next request the app happens to send, and a page
  // showing cached data may send none for minutes
  if (isUnreachable && navigator.onLine) await probeNetwork();
}
