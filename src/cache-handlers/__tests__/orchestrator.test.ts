import { SETTLE_MS } from '@/cache-handlers/handlers/redis';
import { Orchestrator } from '@/cache-handlers/orchestrator';
import { now } from '@/cache-handlers/telemetry';
import type { CacheEntry } from '@/cache-handlers/types';
import { metrics, trace } from '@opentelemetry/api';
import { PrometheusExporter, PrometheusSerializer } from '@opentelemetry/exporter-prometheus';
import * as sdkMetrics from '@opentelemetry/sdk-metrics';
import {
  InMemorySpanExporter,
  SimpleSpanProcessor,
  TracerProvider,
} from '@opentelemetry/sdk-trace';

/** A key whose read fails as if Redis had stopped answering. Hoisted into the mock below. */
const UNREACHABLE_KEY = 'unreachable';

/** Just enough of ioredis for the cache handler, held in memory. */
jest.mock('ioredis', () => {
  class FakeRedis {
    private readonly strings = new Map<string, Buffer>();

    on(): this {
      return this;
    }

    getBuffer(key: string): Promise<Buffer | null> {
      if (key.endsWith(UNREACHABLE_KEY)) return Promise.reject(new Error('Command timed out'));
      return Promise.resolve(this.strings.get(key) ?? null);
    }

    set(key: string, value: Buffer): Promise<'OK'> {
      this.strings.set(key, value);
      return Promise.resolve('OK');
    }

    mget(keys: string[]): Promise<(string | null)[]> {
      return Promise.resolve(keys.map((key) => this.strings.get(key)?.toString() ?? null));
    }

    mset(values: Record<string, number>): Promise<'OK'> {
      for (const [key, value] of Object.entries(values)) {
        this.strings.set(key, Buffer.from(String(value)));
      }
      return Promise.resolve('OK');
    }
  }
  return { __esModule: true, default: FakeRedis };
});

const KEY = 'page:/de/programm';
const TAG = 'doc:generic-page:42';

/** An entry of a render that started at `timestamp`, with its body still being streamed. */
const startRender = (
  timestamp: number,
): { entry: Promise<CacheEntry>; finish: (body: string) => void } => {
  let controller: ReadableStreamDefaultController<Uint8Array> | undefined;
  const value = new ReadableStream<Uint8Array>({
    start(streamController): void {
      controller = streamController;
    },
  });
  return {
    entry: Promise.resolve({
      value,
      tags: [TAG],
      timestamp,
      revalidate: 3600,
      expire: 86_400,
      stale: 300,
    }),
    finish: (body: string): void => {
      controller?.enqueue(new TextEncoder().encode(body));
      controller?.close();
    },
  };
};

/** Writes a finished entry rendered at `timestamp`. */
const writeEntry = async (cache: Orchestrator, key: string, timestamp: number): Promise<void> => {
  const render = startRender(timestamp);
  const written = cache.set(key, render.entry);
  render.finish('body');
  await written;
};

const readBody = async (entry: CacheEntry | undefined): Promise<string | undefined> =>
  entry ? await new Response(entry.value).text() : undefined;

describe('Orchestrator', () => {
  it('refuses an entry whose render overlapped a flush of its tag', async () => {
    const cache = new Orchestrator();
    const render = startRender(Date.now() - 1000);
    const written = cache.set(KEY, render.entry);

    await cache.updateTags([TAG]);
    render.finish('before the edit');
    await written;

    expect(await cache.get(KEY)).toBeUndefined();
  });

  it('serves an entry rendered after the flush', async () => {
    const cache = new Orchestrator();
    await cache.updateTags([TAG]);

    const render = startRender(now() + 10);
    const written = cache.set(KEY, render.entry);
    render.finish('after the edit');
    await written;

    expect(await readBody(await cache.get(KEY))).toBe('after the edit');
  });

  it('serves an entry whose tag was never flushed', async () => {
    const cache = new Orchestrator();
    const render = startRender(Date.now());
    const written = cache.set(KEY, render.entry);
    render.finish('untouched');
    await written;

    expect(await readBody(await cache.get(KEY))).toBe('untouched');
  });

  it('refuses an older entry when the clock of the flushing process runs behind', async () => {
    const cache = new Orchestrator();
    await writeEntry(cache, KEY, Date.now() - 1000);

    const behind = performance.now() - 60_000;
    const clock = jest.spyOn(performance, 'now').mockReturnValue(behind);
    try {
      await cache.updateTags([TAG]);
    } finally {
      clock.mockRestore();
    }

    expect(await cache.get(KEY)).toBeUndefined();
  });

  it('renders an entry from right after a flush once more when the time is over', async () => {
    const clock = jest.spyOn(performance, 'now');
    const setTime = (at: number): void => void clock.mockReturnValue(at - performance.timeOrigin);
    const flushedAt = Date.now();
    const systemClock = jest.spyOn(Date, 'now').mockReturnValue(flushedAt);
    try {
      setTime(flushedAt);
      const cache = new Orchestrator();
      await cache.updateTags([TAG]);
      await writeEntry(cache, KEY, flushedAt + 100);

      setTime(flushedAt + SETTLE_MS - 1);
      expect(await cache.get(KEY)).toMatchObject({ revalidate: 3600 });

      // Next.js serves an entry past `revalidate` and renders it again in the background.
      setTime(flushedAt + SETTLE_MS);
      const settled = await cache.get(KEY);
      expect(settled?.revalidate).toBe(-1);
      expect(await readBody(settled)).toBe('body');

      await writeEntry(cache, KEY, flushedAt + SETTLE_MS + 1);
      expect(await cache.get(KEY)).toMatchObject({ revalidate: 3600 });
    } finally {
      clock.mockRestore();
      systemClock.mockRestore();
    }
  });
});

describe('Orchestrator telemetry', () => {
  const exporter = new PrometheusExporter({ preventServerStart: true });
  const spans = new InMemorySpanExporter();
  const tracer = new TracerProvider({
    spanProcessors: [new SimpleSpanProcessor({ exporter: spans })],
  }).getTracer('test');

  beforeAll(() => {
    metrics.setGlobalMeterProvider(new sdkMetrics.MeterProvider({ readers: [exporter] }));
  });

  afterAll(() => {
    metrics.disable();
  });

  const scrape = async (): Promise<string> => {
    const { resourceMetrics } = await exporter.collect();
    return new PrometheusSerializer().serialize(resourceMetrics);
  };

  /** The `cache.lookup` events a lookup of `key` adds to the span that asked. */
  const lookUp = async (
    cache: Orchestrator,
    key: string,
  ): Promise<Record<string, unknown> | undefined> => {
    const span = tracer.startSpan('trpc.query schedule.getScheduleEntries');
    const active = jest.spyOn(trace, 'getActiveSpan').mockReturnValue(span);
    try {
      await cache.get(key);
    } finally {
      active.mockRestore();
      span.end();
    }
    const finished = spans.getFinishedSpans().at(-1);
    return finished?.events.find((event) => event.name === 'cache.lookup')?.attributes;
  };

  it('tells a fresh, a stale, a missing and an unreachable entry apart', async () => {
    const cache = new Orchestrator();
    await writeEntry(cache, 'fresh', Date.now());
    // revalidate is an hour and expire a day: two hours old is served stale and refreshed
    await writeEntry(cache, 'stale', Date.now() - 2 * 3600 * 1000);

    expect(await lookUp(cache, 'fresh')).toMatchObject({
      'cache.result': 'hit',
      'cache.tags': [TAG],
    });
    expect(await lookUp(cache, 'stale')).toMatchObject({
      'cache.result': 'stale',
      'cache.age_seconds': 7200,
    });
    expect(await lookUp(cache, 'absent')).toMatchObject({ 'cache.result': 'miss' });
    expect(await lookUp(cache, UNREACHABLE_KEY)).toMatchObject({ 'cache.result': 'error' });

    const scraped = await scrape();
    for (const result of ['hit', 'stale', 'miss', 'error']) {
      expect(scraped).toContain(
        `cache_lookups_total{result="${result}",otel_scope_name="nextjs-redis-cache"} 1`,
      );
    }
    expect(scraped).toContain(
      'cache_entry_size_bytes_count{otel_scope_name="nextjs-redis-cache"} 2',
    );
  });

  it('serves an unreachable Redis as a miss', async () => {
    const cache = new Orchestrator();
    await expect(cache.get(UNREACHABLE_KEY)).resolves.toBeUndefined();
  });
});
