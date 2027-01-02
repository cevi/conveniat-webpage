import { FLUSH_RETRY_MS } from '@/cache-handlers/handlers/redis';
import { Orchestrator } from '@/cache-handlers/orchestrator';
import type { CacheEntry } from '@/cache-handlers/types';

/** What the one Redis of both replicas holds, and why it refuses a write, if it does. */
const mockRedis = {
  stored: new Map<string, Buffer>(),
  refusal: undefined as string | undefined,
  isDown: false,
  /** Holds the next answer to a read back until it resolves. */
  readDelay: undefined as Promise<void> | undefined,
};

jest.mock('ioredis', () => {
  class FakeRedis {
    private async run<T>(command: () => T, isWrite: boolean): Promise<T> {
      await Promise.resolve();
      if (mockRedis.isDown) throw new Error('Connection is closed.');
      if (isWrite && mockRedis.refusal !== undefined) throw new Error(mockRedis.refusal);
      return command();
    }

    on(): this {
      return this;
    }

    getBuffer(key: string): Promise<Buffer | null> {
      return this.run(() => mockRedis.stored.get(key) ?? null, false);
    }

    /** Only entries are written with it. They are in the other Redis, which is never full. */
    set(key: string, value: Buffer): Promise<unknown> {
      return this.run(() => mockRedis.stored.set(key, value), false);
    }

    async mget(keys: string[]): Promise<(string | null)[]> {
      const answer = await this.run(
        () => keys.map((key) => mockRedis.stored.get(key)?.toString() ?? null),
        false,
      );
      await mockRedis.readDelay;
      return answer;
    }

    mset(values: Record<string, number>): Promise<unknown> {
      return this.run(() => {
        for (const [key, value] of Object.entries(values)) {
          mockRedis.stored.set(key, Buffer.from(String(value)));
        }
      }, true);
    }
  }
  return { __esModule: true, default: FakeRedis };
});

const OOM = "OOM command not allowed when used memory > 'maxmemory'.";

/** Stores an entry under `key` whose render starts now, or `ago` milliseconds earlier. */
const render = (cache: Orchestrator, key: string, tag: string, ago = 0): Promise<void> =>
  cache.set(
    key,
    Promise.resolve<CacheEntry>({
      value: new Blob(['body']).stream(),
      tags: [tag],
      timestamp: Date.now() - ago,
      revalidate: 3600,
      expire: 86_400,
      stale: 300,
    }),
  );

const isServed = async (cache: Orchestrator, key: string): Promise<boolean> =>
  (await cache.get(key)) !== undefined;

/** Lets the time pass for the clock as well as for the timers. */
const pass = (ms: number): Promise<void> => jest.advanceTimersByTimeAsync(ms);

describe('a flush that Redis does not take', () => {
  let publisher: Orchestrator;
  let other: Orchestrator;

  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['performance'] });
    // The handler takes the later of two clocks; only the faked one counts here.
    jest.spyOn(performance, 'now').mockImplementation(() => Date.now() - performance.timeOrigin);
    mockRedis.stored.clear();
    mockRedis.refusal = undefined;
    mockRedis.isDown = false;
    mockRedis.readDelay = undefined;
    publisher = new Orchestrator();
    other = new Orchestrator();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('takes effect on both replicas once Redis is back', async () => {
    await render(publisher, 'page', 'a', 1000);
    mockRedis.isDown = true;
    await publisher.updateTags(['a']);
    await pass(3 * FLUSH_RETRY_MS);

    mockRedis.isDown = false;
    await pass(FLUSH_RETRY_MS);

    expect(await isServed(publisher, 'page')).toBe(false);
    expect(await isServed(other, 'page')).toBe(false);
  });

  it('takes effect on both replicas once a full Redis has room again', async () => {
    await render(publisher, 'page', 'a', 1000);
    mockRedis.refusal = OOM;
    await publisher.updateTags(['a']);
    await pass(3 * FLUSH_RETRY_MS);
    expect(await isServed(other, 'page')).toBe(true);

    mockRedis.refusal = undefined;
    await pass(FLUSH_RETRY_MS);

    expect(await isServed(other, 'page')).toBe(false);
  });

  it('counts at once on the replica that flushed, while Redis is full', async () => {
    await render(publisher, 'page', 'a', 1000);
    await render(publisher, 'unrelated', 'b', 1000);
    mockRedis.refusal = OOM;
    await publisher.updateTags(['a']);

    expect(await isServed(publisher, 'page')).toBe(false);
    expect(await isServed(publisher, 'unrelated')).toBe(true);

    await pass(1);
    await render(publisher, 'page', 'a');
    expect(await isServed(publisher, 'page')).toBe(true);
    expect(await isServed(other, 'page')).toBe(true);
  });

  it('refuses what the other replica rendered from old entries in the meantime', async () => {
    mockRedis.refusal = OOM;
    await publisher.updateTags(['a']);
    await pass(1000);
    await render(other, 'page', 'a');

    mockRedis.refusal = undefined;
    await pass(FLUSH_RETRY_MS);

    expect(await isServed(publisher, 'page')).toBe(false);
    expect(await isServed(other, 'page')).toBe(false);
  });

  it('is written along with the next flush', async () => {
    await render(publisher, 'page', 'a', 1000);
    mockRedis.refusal = OOM;
    await publisher.updateTags(['a']);
    mockRedis.refusal = undefined;
    await publisher.updateTags(['b']);

    expect(await isServed(other, 'page')).toBe(false);
  });

  it('is written once, so later renders stay valid', async () => {
    mockRedis.refusal = OOM;
    await publisher.updateTags(['a']);
    mockRedis.refusal = undefined;
    await pass(FLUSH_RETRY_MS);

    const written = mockRedis.stored.get('flushed-at:a')?.toString();
    expect(written).toBeDefined();
    await pass(3 * FLUSH_RETRY_MS);
    await publisher.updateTags(['b']);

    expect(mockRedis.stored.get('flushed-at:a')?.toString()).toBe(written);
  });

  it('still counts for a read whose answer was on its way when the retry succeeded', async () => {
    await render(publisher, 'page', 'a', 1000);
    mockRedis.refusal = OOM;
    await publisher.updateTags(['a']);

    const delivery = Promise.withResolvers<void>();
    mockRedis.readDelay = delivery.promise;
    const read = isServed(publisher, 'page');
    await pass(1);
    mockRedis.refusal = undefined;
    await pass(FLUSH_RETRY_MS);
    expect(mockRedis.stored.has('flushed-at:a')).toBe(true);
    delivery.resolve();

    expect(await read).toBe(false);
  });
});
