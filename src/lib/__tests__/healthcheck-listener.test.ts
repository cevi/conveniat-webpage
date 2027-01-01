/** @jest-environment node */
import { startHealthcheckListener } from '@/lib/healthcheck-listener';
import { once } from 'node:events';
import http from 'node:http';
import type { AddressInfo, Server } from 'node:net';

jest.mock('@/lib/chat-sse-streams', () => ({ drainSseStreams: jest.fn() }));

const portOf = (server: Server): number => (server.address() as AddressInfo).port;

/** Asks for `/status` on a new connection, as the healthcheck does. */
const askStatus = async (port: number): Promise<string> => {
  const request = http.get({ host: '127.0.0.1', port, path: '/status', agent: false });
  const [response] = (await once(request, 'response')) as [http.IncomingMessage];
  let body = '';
  for await (const chunk of response) body += String(chunk);
  return body;
};

describe('startHealthcheckListener', () => {
  const servers: Server[] = [];

  afterEach(() => {
    for (const server of servers.splice(0)) server.close();
    // eslint-disable-next-line n/no-process-env
    delete process.env['PORT'];
  });

  it("answers with the app's own response", async () => {
    const app = http.createServer((request, response): void => {
      response.end(`app answers ${request.url ?? ''}`);
    });
    app.listen(0, '127.0.0.1');
    await once(app, 'listening');
    // eslint-disable-next-line n/no-process-env
    process.env['PORT'] = String(portOf(app));

    const listener = startHealthcheckListener(0);
    servers.push(app, listener);
    await once(listener, 'listening');

    await expect(askStatus(portOf(listener))).resolves.toBe('app answers /status');
  });

  it('fails the healthcheck when the app does not listen', async () => {
    // eslint-disable-next-line n/no-process-env
    process.env['PORT'] = '1';
    const listener = startHealthcheckListener(0);
    servers.push(listener);
    await once(listener, 'listening');

    await expect(askStatus(portOf(listener))).rejects.toThrow();
  });
});
