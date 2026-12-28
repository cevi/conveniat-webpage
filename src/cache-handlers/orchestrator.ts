/**
 * src/cache-handlers/default.cts
 */
import { FileSystemCache } from '@/cache-handlers/handlers/file-system';
import { RedisCache } from '@/cache-handlers/handlers/redis';
import { classifyLookup, now, recordEntrySize, recordLookup } from '@/cache-handlers/telemetry';
import type { CacheEntry, CacheOrchestrator, Timestamp } from '@/cache-handlers/types';
import { runOutsideRender } from '@/lib/run-outside-render';
import { createLogger } from '@/utils/server-logger';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';

const isBuild =
  // eslint-disable-next-line n/no-process-env
  process.env['NEXT_PHASE'] === PHASE_PRODUCTION_BUILD || process.argv.includes('build');

const logger = createLogger('cache:orchestrator');

export class Orchestrator implements CacheOrchestrator {
  private readonly fsCache: FileSystemCache;
  private readonly redisCache: RedisCache | undefined;
  private readonly pendingSets = new Map<string, Promise<void>>();
  private readonly instanceId = Math.random().toString(36).slice(7);

  constructor() {
    logger.info('Initializing cache manager', {
      'cache.mode': isBuild ? 'BUILD' : 'RUNTIME',
      'cache.instance': this.instanceId,
    });
    this.fsCache = new FileSystemCache();

    if (!isBuild) {
      this.redisCache = new RedisCache();
    }

    logger.info('Cache manager initialized', {
      'cache.layers': isBuild ? 'FileSystem' : 'Redis, FileSystem',
    });
  }

  /**
   * Note: We ignore 'softTags' mostly because we rely on hard eviction (deleting keys)
   * in updateTags. A key written back by a render that overlapped the eviction is refused by
   * `RedisCache.get`.
   *
   * Next.js calls `get` and `set` inside the prerender, and both read the clock: ioredis to time
   * a command out, OpenTelemetry to record a metric, the logger to stamp a line.
   */
  async get(cacheKey: string): Promise<CacheEntry | undefined> {
    return runOutsideRender(() => this.lookUp(cacheKey));
  }

  async set(cacheKey: string, pendingEntry: Promise<CacheEntry>): Promise<void> {
    return runOutsideRender(() => this.store(cacheKey, pendingEntry));
  }

  private async lookUp(cacheKey: string): Promise<CacheEntry | undefined> {
    // Wait for any pending writes to complete
    // This prevents race conditions where we read a file that is currently being written
    const pendingPromise = this.pendingSets.get(cacheKey);
    if (pendingPromise) {
      await pendingPromise;
    }

    // Try Redis First (Runtime only)
    if (!isBuild && this.redisCache) {
      const startedAt = now();
      let entry: CacheEntry | undefined;
      try {
        const redisResult = await this.redisCache.get(cacheKey);
        // At runtime with Redis, a missing key means it was revalidated/evicted.
        // Do not fall back to stale build-time fsCache!
        entry = redisResult && this.hydrateEntry(redisResult.value, redisResult.metadata);
      } catch (error) {
        // A Redis that fails or stops answering is served as a miss, so the page renders
        // without the cache instead of waiting for it.
        logger.warn('GET failed', { 'cache.key': cacheKey, error });
        recordLookup('error', startedAt);
        return undefined;
      }
      recordLookup(classifyLookup(entry, now()), startedAt, entry);
      return entry;
    }

    // Try FileSystem Second (Fallback/Immutable)
    const fsResult = await this.fsCache.get(cacheKey);
    if (fsResult) {
      return this.hydrateEntry(fsResult.value, fsResult.metadata);
    }

    return undefined;
  }

  private async store(cacheKey: string, pendingEntry: Promise<CacheEntry>): Promise<void> {
    // Create a lock for this key
    // eslint-disable-next-line unicorn/consistent-function-scoping
    let resolveLock: () => void = (): void => {};
    const lock = new Promise<void>((resolve) => {
      resolveLock = resolve;
    });
    this.pendingSets.set(cacheKey, lock);

    try {
      // Await the pending entry to get access to the stream and metadata
      const entry = await pendingEntry;

      // Consume the stream into a Buffer
      const chunks: Uint8Array[] = [];
      const reader = entry.value.getReader();

      try {
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
          if (value) chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }

      const valueBuffer = Buffer.concat(chunks);
      if (!isBuild) recordEntrySize(valueBuffer.length);

      if (isBuild) {
        // Write to FileSystem (Build)
        await this.fsCache.set(cacheKey, valueBuffer, entry);
      } else {
        // Persist to appropriate layer
        if (!this.redisCache) {
          logger.warn('RedisCache not initialized for SET operation', { 'cache.key': cacheKey });
          return;
        }
        await this.redisCache.set(cacheKey, valueBuffer, entry);
      }
    } catch (error) {
      logger.error('SET failed', { 'cache.key': cacheKey, error });
    } finally {
      resolveLock();
      if (this.pendingSets.get(cacheKey) === lock) {
        this.pendingSets.delete(cacheKey);
      }
    }
  }

  /**
   * TAG MANAGEMENT methods
   */

  async refreshTags(): Promise<void> {
    // No-op for our strategy (we use direct Redis commands)
    // eslint-disable-next-line unicorn/no-useless-promise-resolve-reject
    return Promise.resolve();
  }

  async getExpiration(): Promise<Timestamp> {
    // Next.js asks this only for the implicit path tags, which nothing here revalidates, since
    // there is no `revalidatePath`. The tags passed to `revalidateTag` are checked in
    // `RedisCache.get`, which also refuses an entry written back by a render that overlapped
    // the flush.
    // eslint-disable-next-line unicorn/no-useless-promise-resolve-reject
    return Promise.resolve(0);
  }

  async updateTags(tags: string[]): Promise<void> {
    // This is called when revalidation happens.
    // We strictly invalidate the keys associated with these tags.
    if (!this.redisCache) {
      logger.warn('RedisCache not initialized for tag update');
      return;
    }
    await this.redisCache.invalidateTags(tags);
  }

  async revalidateTag(tag: string): Promise<void> {
    // Manually trigger invalidation
    if (!this.redisCache) {
      logger.warn('RedisCache not initialized for tag update');
      return;
    }
    await this.redisCache.invalidateTags([tag]);
  }

  /**
   * Helper to reconstruct the CacheEntry from Buffer + Metadata
   */
  private hydrateEntry(valueBuffer: Buffer, metadata?: Partial<CacheEntry>): CacheEntry {
    return {
      value: this.createStream(valueBuffer),
      timestamp: metadata?.timestamp || Date.now(),
      revalidate: metadata?.revalidate || 0,
      tags: metadata?.tags || [],
      expire: metadata?.expire || 0,
      stale: metadata?.stale || 0,
    };
  }

  private createStream(buffer: Buffer): ReadableStream<Uint8Array> {
    return new ReadableStream({
      start(controller: ReadableStreamDefaultController<Uint8Array>): void {
        controller.enqueue(new Uint8Array(buffer));
        controller.close();
      },
    });
  }
}

declare global {
  var cacheOrchestrator: Orchestrator | undefined;
}

const cacheOrchestrator = globalThis.cacheOrchestrator ?? new Orchestrator();

if (!isBuild) {
  globalThis.cacheOrchestrator = cacheOrchestrator;
}

export default cacheOrchestrator;
