import type { Orchestrator } from '@/cache-handlers/orchestrator';
import type { CacheEntry } from '@/cache-handlers/types';

const STATE_URL = 'redis://state:6379';
const CACHE_URL = 'redis://cache:6379';

interface Stored {
  value: string;
  ttl: number | undefined;
}

/** What each Redis holds, by its URL and then by key. Clients of one URL share it. */
const mockServers = new Map<string, Map<string, Stored>>();

jest.mock('ioredis', () => {
  class FakeRedis {
    private readonly stored: Map<string, Stored>;

    constructor(url: string) {
      this.stored = mockServers.get(url) ?? new Map<string, Stored>();
      mockServers.set(url, this.stored);
    }

    on(): this {
      return this;
    }

    getBuffer(key: string): Promise<Buffer | null> {
      const entry = this.stored.get(key);
      return Promise.resolve(entry ? Buffer.from(entry.value, 'latin1') : null);
    }

    set(key: string, value: Buffer, _unit: 'EX', ttl: number): Promise<'OK'> {
      this.stored.set(key, { value: value.toString('latin1'), ttl });
      return Promise.resolve('OK');
    }

    mset(values: Record<string, number>): Promise<'OK'> {
      for (const [key, value] of Object.entries(values)) {
        this.stored.set(key, { value: String(value), ttl: undefined });
      }
      return Promise.resolve('OK');
    }

    mget(keys: string[]): Promise<(string | null)[]> {
      return Promise.resolve(keys.map((key) => this.stored.get(key)?.value ?? null));
    }
  }
  return { __esModule: true, default: FakeRedis };
});

const DAY = 24 * 60 * 60;

/** A handler that reads its Redis URLs from the environment as it is now. */
const startHandler = async (cacheUrl?: string): Promise<Orchestrator> => {
  jest.resetModules();
  // eslint-disable-next-line n/no-process-env
  process.env['REDIS_URL'] = STATE_URL;
  // eslint-disable-next-line n/no-process-env
  process.env['CACHE_REDIS_URL'] = cacheUrl ?? '';
  const handler = await import('@/cache-handlers/orchestrator');
  return new handler.Orchestrator();
};

const write = (cache: Orchestrator, key: string, expire: number): Promise<void> =>
  cache.set(
    key,
    Promise.resolve<CacheEntry>({
      value: new Blob(['body']).stream(),
      tags: ['header'],
      timestamp: Date.now() - 1000,
      revalidate: 60,
      expire,
      stale: 60,
    }),
  );

const keysOf = (url: string): string[] => [...(mockServers.get(url)?.keys() ?? [])];

describe('the Redis instances of the cache', () => {
  beforeEach(() => mockServers.clear());

  it('keeps the entries out of the state and the flush times out of the cache', async () => {
    const cache = await startHandler(CACHE_URL);
    await write(cache, 'page', DAY);
    await cache.updateTags(['header', 'footer']);

    expect(keysOf(CACHE_URL)).toEqual(['use-cache:page']);
    expect(keysOf(STATE_URL)).toEqual(['flushed-at:header', 'flushed-at:footer']);
    expect(await cache.get('page')).toBeUndefined();
  });

  it('shares the Redis of the state without a CACHE_REDIS_URL', async () => {
    const cache = await startHandler();
    await write(cache, 'page', DAY);

    expect(keysOf(STATE_URL)).toEqual(['use-cache:page']);
    expect(await cache.get('page')).toBeDefined();
  });

  it('lets every entry run out within 30 days', async () => {
    const cache = await startHandler(CACHE_URL);
    await write(cache, 'day', DAY);
    await write(cache, 'forever', 0xff_ff_ff_fe);
    await write(cache, 'never served', 0);

    const ttls = [...(mockServers.get(CACHE_URL) ?? [])].map(([key, { ttl }]) => [key, ttl]);
    expect(ttls).toEqual([
      ['use-cache:day', DAY],
      ['use-cache:forever', 30 * DAY],
    ]);
  });
});
