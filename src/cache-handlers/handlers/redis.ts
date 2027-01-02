import { BaseCacheHandler } from '@/cache-handlers/handlers/base';
import { now } from '@/cache-handlers/telemetry';
import type { CacheEntry } from '@/cache-handlers/types';
import { defineCounter } from '@/lib/telemetry/metrics';
import { createLogger } from '@/utils/server-logger';
import Redis from 'ioredis';

const logger = createLogger('cache:redis');
// eslint-disable-next-line n/no-process-env
const STATE_REDIS_URL = process.env['REDIS_URL'] || 'redis://localhost:6379';
/** The Redis that may evict what it holds, so only the cache entries go there. */
// eslint-disable-next-line n/no-process-env
const CACHE_REDIS_URL = process.env['CACHE_REDIS_URL'] || STATE_REDIS_URL;

/** Prefix of the cache entries, which tells them apart where they share a Redis with the state. */
const ENTRY_PREFIX = 'use-cache:';

/**
 * Prefix of the key holding the time a tag was last flushed, in milliseconds. It has no TTL, because
 * the page shells on a replica's disk are checked against it for as long as they exist, and there is
 * one per tag ever flushed. It belongs to the state: losing one makes flushed content valid again.
 */
const FLUSHED_AT_PREFIX = 'flushed-at:';

/**
 * The longest an entry stays in Redis. `cacheLife('max')` asks for 136 years, while the keys carry
 * the id of the build, so after a release nothing reads the entries of the one before.
 */
const MAX_TTL_SECONDS = 30 * 24 * 60 * 60;

/**
 * How long after a flush a render may still come out with the old content. Its own start does not
 * tell: it can join the render of a nested entry that another request started before the flush, a
 * page shell is stamped when it is stored and not when its render started, and the clocks of two
 * replicas differ by some milliseconds. So whatever was rendered this soon after a flush is rendered
 * once more when the time is over. It has to be longer than a render takes.
 */
export const SETTLE_MS = 10_000;

/**
 * The time up to which a render counts as stale, in milliseconds.
 *
 * @param flushedAt When the tag was flushed.
 * @param at The current time.
 */
export const staleUntil = (flushedAt: number, at: number): number =>
  at >= flushedAt + SETTLE_MS ? flushedAt + SETTLE_MS : flushedAt;

/**
 * How long after a failed write of flush times they are written again. A timer and not the
 * reconnect, because a Redis that refuses writes as it is full stays connected.
 */
export const FLUSH_RETRY_MS = 5000;

/**
 * How long a command may take before ioredis rejects it. `connectTimeout` and
 * `maxRetriesPerRequest` only act when the connection drops; a Redis that stays connected but
 * stops answering would otherwise hold every `'use cache'` read, and with it the render. A read
 * that times out is a miss, so the page renders without the cache.
 */
export const COMMAND_TIMEOUT_MS = 1000;

/**
 * How long a connection with unanswered commands may stay silent before it is closed and opened
 * again. A connection that died without a FIN would otherwise stay `ready` until the kernel gives
 * up on it minutes later, with every command timing out on it. It is well above the command timeout
 * because its timer, too, fires before the replies that arrived during an event loop stall are read.
 */
export const SOCKET_TIMEOUT_MS = 5000;

/**
 * Connection errors repeat on every reconnect attempt — about every 2 s during an outage — and
 * at error level they would drown the log the alerts read (#2161). The first one is logged at
 * error, the ones within a minute at debug, which production switches on with `LOG_LEVEL`.
 */
const ERROR_LOG_INTERVAL_MS = 60_000;
let lastErrorLoggedAt = Number.NEGATIVE_INFINITY;

const cacheInvalidationCounter = defineCounter<{ type: 'tag' }>({
  scope: 'nextjs-redis-cache',
  name: 'cache_invalidation_total',
  description: 'Cache tags flushed',
});

const createClient = (url: string, lazyConnect: boolean): Redis => {
  const redis = new Redis(url, {
    lazyConnect,
    connectTimeout: 2000,
    commandTimeout: COMMAND_TIMEOUT_MS,
    socketTimeout: SOCKET_TIMEOUT_MS,
    maxRetriesPerRequest: 1,
    retryStrategy: (times: number): number | void | null => Math.min(times * 50, 2000),
  });

  redis.on('error', (error: { code: string }) => {
    if (error.code === 'EAI_AGAIN') return;
    const at = Math.round(now());
    if (at - lastErrorLoggedAt < ERROR_LOG_INTERVAL_MS) {
      logger.debug('Connection error', { error });
      return;
    }
    lastErrorLoggedAt = at;
    logger.error('Connection error', { error });
  });
  return redis;
};

/**
 * A connection to the Redis that holds the tag flush times.
 *
 * @param options.lazyConnect Whether to connect on the first command, or right away.
 */
export const createFlushTimesRedisClient = ({ lazyConnect = true } = {}): Redis =>
  createClient(STATE_REDIS_URL, lazyConnect);

/**
 * The time each tag was last flushed by any replica, in milliseconds, in the order of `tags`;
 * `undefined` for a tag never flushed.
 */
export const readFlushedAt = async (
  redis: Redis,
  tags: string[],
): Promise<(number | undefined)[]> => {
  const values = await redis.mget(tags.map((tag) => `${FLUSHED_AT_PREFIX}${tag}`));
  return values.map((value) => (value === null ? undefined : Number(value)));
};

/**
 * The current time, as the time of a flush. Next.js stamps the entries with the clock of the
 * process, which falls behind the system clock when the machine was paused. The later of the two
 * never lets an old entry pass as new.
 */
const flushTime = (): number => Math.max(Math.ceil(now()), Date.now());

export class RedisCache extends BaseCacheHandler {
  name = 'Redis';
  private readonly entries = createClient(CACHE_REDIS_URL, true);
  private readonly flushTimes = createFlushTimesRedisClient();
  /** The flushes Redis has not confirmed yet: each tag with the time it was flushed. */
  private readonly pendingFlushes = new Map<string, number>();
  private retryTimer: NodeJS.Timeout | undefined;

  /**
   * The entry under `key`, or `undefined` when there is none or its tags were flushed after its
   * render. Rejects when Redis fails or times out, so the caller can tell an outage from a miss.
   */
  async get(key: string): Promise<{ value: Buffer; metadata?: Partial<CacheEntry> } | undefined> {
    const data = await this.entries.getBuffer(`${ENTRY_PREFIX}${key}`);
    if (!data) return;

    const entry = this.deserialize(data);
    if (!entry) return;
    const flushedAt = await this.lastFlushOf(entry.metadata);
    if (flushedAt === undefined || entry.metadata.timestamp > staleUntil(flushedAt, now())) {
      return entry;
    }
    if (entry.metadata.timestamp > flushedAt) {
      // Next.js serves it and renders it again in the background.
      return { ...entry, metadata: { ...entry.metadata, revalidate: -1 } };
    }
    logger.debug('Discarding an entry rendered before a flush of its tags', {
      'cache.tags': entry.metadata.tags.join(', '),
    });
    return;
  }

  async set(key: string, value: Buffer, metadata: CacheEntry): Promise<void> {
    // Fires on every cache write; the dominant source of log volume before #1525.
    logger.debug('SET called', { 'cache.key': key });

    const ttl = Math.min(metadata.expire, MAX_TTL_SECONDS);
    // Next.js never serves an entry that expires at once, and Redis refuses a TTL of 0.
    if (ttl <= 0) return;

    try {
      const finalBuffer = this.serialize(value, metadata);
      await this.entries.set(`${ENTRY_PREFIX}${key}`, finalBuffer, 'EX', ttl);
    } catch (error) {
      logger.error('SET failed', { 'cache.key': key, error });
    }
  }

  /**
   * Records that `tags` were flushed now. `get` refuses every entry of these tags rendered before,
   * so nothing has to be deleted: the next render overwrites the entry under the same key, and one
   * nobody asks for again runs out on its own.
   *
   * Never rejects. Flushes that Redis does not take are written again until it does; a process that
   * ends before that loses them.
   */
  async invalidateTags(tags: string[]): Promise<void> {
    if (tags.length === 0) return;
    logger.info('Invalidating tags', { 'cache.tags': tags.join(', ') });
    const flushedAt = flushTime();
    for (const tag of tags) this.pendingFlushes.set(tag, flushedAt);
    await this.writePendingFlushes();
  }

  /**
   * Writes every pending flush with the current time and not with its own. Until Redis knows of a
   * flush, a page can be rendered from a nested entry with the old content, and its timestamp is
   * later than the flush.
   */
  private async writePendingFlushes({ isRetry = false } = {}): Promise<void> {
    const flushes = [...this.pendingFlushes];
    if (flushes.length === 0) return;
    const tags = flushes.map(([tag]) => tag).join(', ');
    const flushedAt = flushTime();
    try {
      await this.flushTimes.mset(
        Object.fromEntries(flushes.map(([tag]) => [`${FLUSHED_AT_PREFIX}${tag}`, flushedAt])),
      );
    } catch (error) {
      // An outage repeats this every few seconds, so only the flush itself is worth a warning.
      logger[isRetry ? 'debug' : 'warn']('Invalidate tags failed', { 'cache.tags': tags, error });
      this.retryTimer ??= setTimeout(() => {
        this.retryTimer = undefined;
        void this.writePendingFlushes({ isRetry: true });
      }, FLUSH_RETRY_MS).unref();
      return;
    }
    // A tag flushed again during the write stays pending, until the write of that flush is done.
    const written = flushes.filter(
      ([tag, pendingAt]) => this.pendingFlushes.get(tag) === pendingAt,
    );
    for (const [tag] of written) this.pendingFlushes.delete(tag);
    cacheInvalidationCounter.add(written.length, { type: 'tag' });
    if (isRetry) logger.info('Invalidated tags after a retry', { 'cache.tags': tags });
  }

  /**
   * When one of the entry's tags was last flushed. Next.js stamps every entry with the time its
   * render started, so an entry older than that may hold the old content, even one whose render
   * finished after the flush.
   *
   * A full Redis still answers reads, so the flushes it has not taken count as well.
   */
  private async lastFlushOf(metadata: CacheEntry): Promise<number | undefined> {
    // `deserialize` does not validate the metadata.
    const tags = Array.isArray(metadata.tags) ? metadata.tags : [];
    if (tags.length === 0 || typeof metadata.timestamp !== 'number') return undefined;

    // Read before the answer of Redis: a flush can be written, and no longer be pending, while an
    // answer from before that write is still on its way.
    const pending = tags.map((tag) => this.pendingFlushes.get(tag));
    const flushTimes = await readFlushedAt(this.flushTimes, tags);
    const flushedAt = [...flushTimes, ...pending].filter((value) => value !== undefined);
    return flushedAt.length === 0 ? undefined : Math.max(...flushedAt);
  }
}
