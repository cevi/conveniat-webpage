/**
 * The server cache handler (`cacheHandler`, singular): Next.js's own file system cache, which
 * also learns of tag flushes made by the other replica.
 *
 * Page shells (`APP_PAGE` and `APP_ROUTE` entries) stay on each replica's disk and in its memory.
 * Next.js checks them against a tag manifest held in the process, which only a `revalidateTag()`
 * on the same replica updates. So after an editor published the header, the replica that did not
 * handle the publish kept serving the old shell until its own revalidate time ran out (#2645).
 *
 * `revalidateTag()` also reaches the `'use cache'` handler, which records the time of each flush
 * in Redis. Before Next.js checks a shell, this handler copies those times into the local tag
 * manifest, as if the flush had happened here. Next.js then treats the shell exactly as it does
 * after a local `revalidateTag(tag, 'max')`: it serves it once more and renders it again in the
 * background, reading the fresh `'use cache'` entries from Redis.
 */
import {
  createFlushTimesRedisClient,
  readFlushedAt,
  staleUntil,
} from '@/cache-handlers/handlers/redis';
import { now, recordShellTagCheck } from '@/cache-handlers/telemetry';
import { createLogger } from '@/utils/server-logger';
import type Redis from 'ioredis';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';
import { NEXT_CACHE_IMPLICIT_TAG_ID, NEXT_CACHE_TAGS_HEADER } from 'next/dist/lib/constants';
import type { CacheHandler, CacheHandlerValue } from 'next/dist/server/lib/incremental-cache';
import FileSystemCacheExport from 'next/dist/server/lib/incremental-cache/file-system-cache';
import { tagsManifest } from 'next/dist/server/lib/incremental-cache/tags-manifest.external';

const logger = createLogger('cache:incremental');

/**
 * `build:cache` bundles this file as an ES module of a `"type": "module"` package, so the default
 * import of Next.js's CommonJS file is its whole `module.exports`, with the class at `default`.
 * Jest compiles it as CommonJS and hands over the class itself.
 */
const FileSystemCache =
  'default' in FileSystemCacheExport
    ? (FileSystemCacheExport as unknown as { default: typeof FileSystemCacheExport }).default
    : FileSystemCacheExport;

/**
 * How long a shell read waits for the flush times. Redis answers in well under a millisecond; past
 * this, the replica serves its local shell rather than hold the page for a slow Redis.
 */
const FLUSH_TIMES_DEADLINE_MS = 50;

class DeadlineExceededError extends Error {
  override name = 'DeadlineExceededError';
}

/**
 * Rejects once `ms` passed, unless `promise` settles first.
 *
 * A blocked event loop runs its due timers before it reads its sockets, so after a stall the timer
 * fires while the answer already waits in the socket buffer. `setImmediate` runs after that read:
 * an answer that has arrived wins, and one that has not is still given up on right away.
 *
 * A `promise` that rejects after the deadline is not an unhandled rejection, because the race
 * keeps its handlers on it.
 */
const withDeadline = async <T>(promise: Promise<T>, ms: number): Promise<T> => {
  let timer: NodeJS.Timeout | undefined;
  let immediate: NodeJS.Immediate | undefined;
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      immediate = setImmediate(() =>
        reject(new DeadlineExceededError(`no answer within ${ms} ms`)),
      );
    }, ms);
  });
  try {
    return await Promise.race([promise, deadline]);
  } finally {
    clearTimeout(timer);
    clearImmediate(immediate);
  }
};

const isBuild =
  // eslint-disable-next-line n/no-process-env
  process.env['NEXT_PHASE'] === PHASE_PRODUCTION_BUILD || process.argv.includes('build');

/**
 * The tags on a cached page or route response that `revalidateTag()` can flush, empty for any other
 * entry. Only responses carry `headers`; a fetch keeps its tags elsewhere, and nothing here uses
 * the fetch cache.
 *
 * Next.js also stamps a tag per path segment on every response. Only `revalidatePath()` flushes
 * those, and nothing here calls it, so there is nothing to look up for them.
 */
const flushableTags = (entry: CacheHandlerValue | null): string[] => {
  const value = entry?.value;
  if (value === null || value === undefined || !('headers' in value)) return [];
  const header = value.headers?.[NEXT_CACHE_TAGS_HEADER];
  if (typeof header !== 'string' || header === '') return [];
  return header.split(',').filter((tag) => !tag.startsWith(NEXT_CACHE_IMPLICIT_TAG_ID));
};

/**
 * Copies the flush times of `tags` from Redis into the local tag manifest. It does so whenever the
 * answer arrives, so one that misses the deadline of its own request still counts for the next.
 */
const syncFlushTimes = async (redis: Redis, tags: string[]): Promise<void> => {
  const flushedAt = await readFlushedAt(redis, tags);
  for (const [index, tag] of tags.entries()) {
    const flushed = flushedAt[index];
    if (flushed === undefined) continue;
    const stale = staleUntil(flushed, now());
    const local = tagsManifest.get(tag);
    if ((local?.stale ?? 0) >= stale) continue;
    tagsManifest.set(tag, { ...local, stale });
  }
};

export default class IncrementalCache extends FileSystemCache {
  // One connection per process: Next.js builds a handler for every request. It connects when this
  // file loads, which gives the handshake a head start on the deadline of the first shell read.
  private static readonly redis: Redis | undefined = isBuild
    ? undefined
    : createFlushTimesRedisClient({ lazyConnect: false });

  override async get(...args: Parameters<CacheHandler['get']>): Promise<CacheHandlerValue | null> {
    const readStartedAt = performance.now();
    const entry = await super.get(...args);
    const redis = IncrementalCache.redis;
    const tags = flushableTags(entry);
    if (redis === undefined || tags.length === 0) return entry;

    const startedAt = performance.now();
    try {
      await withDeadline(syncFlushTimes(redis, tags), FLUSH_TIMES_DEADLINE_MS);
      const waitedMs = performance.now() - startedAt;
      recordShellTagCheck(waitedMs > FLUSH_TIMES_DEADLINE_MS ? 'late' : 'ok', waitedMs);
    } catch (error) {
      const waitedMs = performance.now() - startedAt;
      const isTimeout = error instanceof DeadlineExceededError;
      recordShellTagCheck(isTimeout ? 'timeout' : 'error', waitedMs);
      // Serve what this replica has; it is at worst as stale as before #2645.
      logger.warn('Reading tag flushes failed, serving the local entry', {
        error,
        'cache.waited_ms': waitedMs,
        // How long the event loop kept the due timer waiting: near zero when Redis was slow.
        ...(isTimeout && { 'cache.timer_late_ms': waitedMs - FLUSH_TIMES_DEADLINE_MS }),
        'cache.entry_read_ms': startedAt - readStartedAt,
        'redis.status': redis.status,
      });
    }
    return entry;
  }
}
