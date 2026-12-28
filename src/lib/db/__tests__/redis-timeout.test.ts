import type { AddressInfo, Server, Socket } from 'node:net';
import { createServer } from 'node:net';

// The client's URL is read from the validated env, which throws without every variable a
// deployment sets. The test points it at the fake Redis below instead of filling the schema in.
// eslint-disable-next-line n/no-process-env
process.env['CHECK_ENV_VARIABLES'] = 'false';

/**
 * A Redis that accepts the connection and never answers, like one stalled by memory pressure or a
 * long command. The rate limit, the locks and the mail queue must give up on it instead of
 * waiting forever.
 */
describe('db Redis client against a Redis that stopped answering', () => {
  let server: Server;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    server = createServer((socket) => {
      sockets.push(socket);
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  });

  afterAll(async () => {
    for (const socket of sockets) socket.destroy();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('rejects a read instead of waiting forever', async () => {
    const { port } = server.address() as AddressInfo;
    // eslint-disable-next-line n/no-process-env
    process.env['REDIS_URL'] = `redis://127.0.0.1:${port}`;
    const { redis, COMMAND_TIMEOUT_MS } = await import('@/lib/db/redis');
    const started = Date.now();
    try {
      await expect(redis.get('rate-limit:chat.sendMessage:someone')).rejects.toThrow(
        'Command timed out',
      );
      expect(Date.now() - started).toBeLessThan(COMMAND_TIMEOUT_MS + 1000);
    } finally {
      redis.disconnect();
    }
  });
});
