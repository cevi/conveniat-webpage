import type IncrementalCache from '@/cache-handlers/incremental';
import { metrics } from '@opentelemetry/api';
import { PrometheusExporter, PrometheusSerializer } from '@opentelemetry/exporter-prometheus';
import * as sdkMetrics from '@opentelemetry/sdk-metrics';
import { tagsManifest } from 'next/dist/server/lib/incremental-cache/tags-manifest.external';
import { setTimeout as sleep } from 'node:timers/promises';
import { Worker } from 'node:worker_threads';

/**
 * The shell cache against a Redis on a real socket. The server runs on a thread of its own, so it
 * keeps answering while the event loop of the test is blocked.
 */

const mockWarn = jest.fn<void, [string, Record<string, unknown>]>();
jest.mock('@/utils/server-logger', () => ({
  createLogger: (): object => ({
    warn: mockWarn,
    error: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
  }),
}));

const TAG = 'global:footer';
const FLUSHED_AT = 9_999_999_999_999;
const ROUTE_KEY = '/de/app';

/**
 * How long the server takes to answer an `MGET`. At `SILENT` it never does, until the client opens a
 * new connection.
 */
const DELAY = 0;
/** How many connections the server accepted. */
const CONNECTIONS = 1;
const SILENT = -1;
const shared = new Int32Array(new SharedArrayBuffer(8));

const SERVER = `
  const { createServer } = require('node:net');
  const { parentPort, workerData: shared } = require('node:worker_threads');
  const bulk = (text) => '$' + text.length + '\\r\\n' + text + '\\r\\n';
  const answer = (socket, name) => {
    if (name === 'HELLO') return socket.write('-ERR unknown command HELLO\\r\\n');
    if (name === 'INFO') return socket.write(bulk('redis_version:8.0.0\\r\\nloading:0'));
    if (name !== 'MGET') return socket.write('+OK\\r\\n');
    const delay = Atomics.load(shared, ${DELAY});
    if (delay >= 0) setTimeout(() => socket.write('*1\\r\\n' + bulk('${FLUSHED_AT}')), delay);
  };
  const server = createServer((socket) => {
    Atomics.add(shared, ${CONNECTIONS}, 1);
    Atomics.compareExchange(shared, ${DELAY}, ${SILENT}, 0);
    socket.on('error', () => {});
    socket.on('data', (data) => {
      for (const [, name] of data.toString().matchAll(/\\*\\d+\\r\\n\\$\\d+\\r\\n(\\w+)/g)) {
        answer(socket, name.toUpperCase());
      }
    });
  });
  server.listen(0, '127.0.0.1', () => parentPort.postMessage(server.address().port));
`;

interface HandlerInternals {
  redis: { status: string; disconnect: () => void };
}

const waitFor = async (condition: () => boolean, ms: number): Promise<void> => {
  const deadline = performance.now() + ms;
  while (!condition()) {
    if (performance.now() > deadline) throw new Error(`not reached within ${ms} ms`);
    await sleep(10);
  }
};

const blockEventLoop = (ms: number): void => {
  const end = performance.now() + ms;
  while (performance.now() < end);
};

describe('IncrementalCache against a Redis on a socket', () => {
  const exporter = new PrometheusExporter({ preventServerStart: true });
  let server: Worker;
  let handler: IncrementalCache;
  let redis: HandlerInternals['redis'];

  const readShell = async (): Promise<number> => {
    const started = performance.now();
    const entry = await handler.get(ROUTE_KEY, { kind: 'APP_ROUTE' } as never);
    expect(entry).not.toBeNull();
    return performance.now() - started;
  };

  /** How often a check ended with `result` so far. */
  const countOf = async (result: string): Promise<number> => {
    const { resourceMetrics } = await exporter.collect();
    const scraped = new PrometheusSerializer().serialize(resourceMetrics);
    const line = new RegExp(`^cache_shell_tag_checks_total{result="${result}".*} (\\d+)$`, 'm');
    return Number(line.exec(scraped)?.[1] ?? 0);
  };

  beforeAll(async () => {
    metrics.setGlobalMeterProvider(new sdkMetrics.MeterProvider({ readers: [exporter] }));
    server = new Worker(SERVER, { eval: true, workerData: shared });
    const port = await new Promise<number>((resolve) => server.once('message', resolve));
    // eslint-disable-next-line n/no-process-env
    process.env['REDIS_URL'] = `redis://127.0.0.1:${port}`;

    const { default: Handler } = await import('@/cache-handlers/incremental');
    redis = (Handler as unknown as HandlerInternals).redis;
    handler = new Handler({
      fs: {} as never,
      serverDistDir: '/nonexistent',
      flushToDisk: false,
      maxMemoryCacheSize: 1024 * 1024,
      revalidatedTags: [],
    } as never);
    await handler.set(
      ROUTE_KEY,
      {
        kind: 'APP_ROUTE',
        body: Buffer.from('<footer>old</footer>'),
        status: 200,
        headers: { 'x-next-cache-tags': TAG },
      } as never,
      { cacheControl: { revalidate: false, expire: undefined } } as never,
    );
  });

  beforeEach(() => {
    tagsManifest.clear();
    mockWarn.mockClear();
  });

  afterAll(async () => {
    redis.disconnect();
    await server.terminate();
    metrics.disable();
  });

  it('connects before the first shell is read', async () => {
    await waitFor(() => redis.status === 'ready', 2000);
  });

  it('takes an answer that arrived while the event loop was blocked', async () => {
    const late = await countOf('late');
    Atomics.store(shared, DELAY, 20);

    const read = readShell();
    setImmediate(() => blockEventLoop(300));

    expect(await read).toBeGreaterThan(200);
    expect(tagsManifest.get(TAG)?.stale).toBe(FLUSHED_AT);
    expect(mockWarn).not.toHaveBeenCalled();
    expect(await countOf('late')).toBe(late + 1);
  });

  it('gives up on a slow answer at the deadline, but keeps it for the next request', async () => {
    const timeouts = await countOf('timeout');
    Atomics.store(shared, DELAY, 800);

    const waited = await readShell();
    expect(waited).toBeGreaterThan(45);
    expect(waited).toBeLessThan(700);
    expect(tagsManifest.has(TAG)).toBe(false);
    expect(await countOf('timeout')).toBe(timeouts + 1);

    expect(mockWarn).toHaveBeenCalledTimes(1);
    const attributes = mockWarn.mock.calls[0]?.[1];
    expect(attributes).toMatchObject({
      'cache.waited_ms': expect.any(Number) as unknown,
      'cache.timer_late_ms': expect.any(Number) as unknown,
      'cache.entry_read_ms': expect.any(Number) as unknown,
      'redis.status': 'ready',
    });
    expect(Number(attributes?.['cache.timer_late_ms'])).toBeCloseTo(
      Number(attributes?.['cache.waited_ms']) - 50,
    );

    await waitFor(() => tagsManifest.get(TAG)?.stale === FLUSHED_AT, 2000);
  });

  it('counts an answer in time', async () => {
    const ok = await countOf('ok');
    Atomics.store(shared, DELAY, 0);

    // Several, because a busy machine can stall one of them past the deadline.
    for (let read = 0; read < 5; read++) await readShell();

    expect(tagsManifest.get(TAG)?.stale).toBe(FLUSHED_AT);
    expect(await countOf('ok')).toBeGreaterThan(ok);
  });

  it('replaces a connection that went silent', async () => {
    const connections = Atomics.load(shared, CONNECTIONS);
    Atomics.store(shared, DELAY, SILENT);
    // The command itself is rejected a second later, long after the shell was served. Jest fails
    // the test if nobody handles that rejection.
    await readShell();

    await waitFor(() => Atomics.load(shared, CONNECTIONS) > connections, 8000);
    await waitFor(() => redis.status === 'ready', 2000);
    await readShell();
    await waitFor(() => tagsManifest.get(TAG)?.stale === FLUSHED_AT, 2000);
  }, 20_000);
});
