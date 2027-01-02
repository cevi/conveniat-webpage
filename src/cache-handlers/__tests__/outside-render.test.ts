import type { Orchestrator } from '@/cache-handlers/orchestrator';
import type { CacheEntry } from '@/cache-handlers/types';
import { metrics } from '@opentelemetry/api';
import { PrometheusExporter } from '@opentelemetry/exporter-prometheus';
import { MeterProvider } from '@opentelemetry/sdk-metrics';
import { AsyncLocalStorage } from 'node:async_hooks';
import type { AddressInfo, Server, Socket } from 'node:net';
import { createServer } from 'node:net';

/** What the fake Redis answers: no entry under any key, and every write accepted. */
const replies: Record<string, string> = {
  get: '$-1\r\n',
  info: '$0\r\n\r\n',
  set: '+OK\r\n',
  mset: '+OK\r\n',
};

/** Answers each command of a request. Refusing `HELLO` makes ioredis speak the older protocol. */
const answer = (request: Buffer): string =>
  [...request.toString().matchAll(/\*\d+\r\n\$\d+\r\n(\w+)/g)]
    .map(([, command = '']) => command.toLowerCase())
    .map((command) => replies[command] ?? `-ERR unknown command '${command}'\r\n`)
    .join('');

/** Stands in for the store Next.js reads to tell whether code runs in a prerender. */
const render = new AsyncLocalStorage<string>();

const entry = (): CacheEntry => ({
  value: new Blob(['cached']).stream(),
  tags: ['header'],
  stale: 0,
  timestamp: 1,
  expire: 60,
  revalidate: 60,
});

/**
 * Next.js aborts a prerender that reads `Date.now()`, and it runs the cache handler inside the
 * prerender. So nothing the handler does may read the clock there, with the real Redis client and
 * a running metrics SDK, which both read it.
 */
describe('cache handler inside a prerender', () => {
  let server: Server;
  let cache: Orchestrator;
  let clockReads: { inRender: number; outside: number };
  const sockets: Socket[] = [];

  beforeAll(async () => {
    metrics.setGlobalMeterProvider(
      new MeterProvider({ readers: [new PrometheusExporter({ preventServerStart: true })] }),
    );
    server = createServer((socket) => {
      sockets.push(socket);
      socket.on('data', (request) => socket.write(answer(request)));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    // eslint-disable-next-line n/no-process-env
    process.env['REDIS_URL'] = `redis://127.0.0.1:${port}`;
    const handler = await import('@/cache-handlers/orchestrator');
    cache = new handler.Orchestrator();
  });

  afterAll(async () => {
    metrics.disable();
    const { entries, flushTimes } = (
      cache as unknown as {
        redisCache: Record<'entries' | 'flushTimes', { disconnect: () => void }>;
      }
    ).redisCache;
    entries.disconnect();
    flushTimes.disconnect();
    for (const socket of sockets) socket.destroy();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(() => {
    clockReads = { inRender: 0, outside: 0 };
    const readClock = Date.now.bind(Date);
    jest.spyOn(Date, 'now').mockImplementation(() => {
      if (render.getStore() === undefined) clockReads.outside += 1;
      else clockReads.inRender += 1;
      return readClock();
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('reads no clock in the render when it looks an entry up', async () => {
    await render.run('prerender', () => cache.get('page'));

    expect(clockReads).toStrictEqual({ inRender: 0, outside: expect.any(Number) as number });
    expect(clockReads.outside).toBeGreaterThan(0);
  });

  it('reads no clock in the render when it stores an entry', async () => {
    await render.run('prerender', () => cache.set('page', Promise.resolve(entry())));

    expect(clockReads).toStrictEqual({ inRender: 0, outside: expect.any(Number) as number });
    expect(clockReads.outside).toBeGreaterThan(0);
  });

  it('hands the answer back to the render that asked', async () => {
    const seen = await render.run('prerender', async () => {
      await cache.get('page');
      return render.getStore();
    });

    expect(seen).toBe('prerender');
  });
});
