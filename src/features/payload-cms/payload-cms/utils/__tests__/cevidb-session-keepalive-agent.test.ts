const config = { baseUrl: '', apiToken: '', browserCookie: '' };
jest.mock('@/lib/hitobito', () => ({
  get HITOBITO_CONFIG(): typeof config {
    return config;
  },
}));

import { keepCeviDatabaseSessionAlive } from '@/features/payload-cms/payload-cms/utils/cevidb-session-keepalive';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Payload } from 'payload';

// The `fetch` built into Node refuses an agent that speaks another version of the dispatcher API,
// and the keep-alive would report every such refusal as Cevi.DB being unreachable.
it('sends the request through its own agent', async () => {
  const cookies: (string | undefined)[] = [];
  const server = createServer((request, response) => {
    cookies.push(request.headers.cookie);
    response.end('a page');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  config.baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const payload = {
    findGlobal: () => Promise.resolve({ browserCookie: '_session_id=abc' }),
    logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn() },
  } as unknown as Payload;
  const flags = {
    set: jest.fn().mockResolvedValue('OK'),
    setex: jest.fn().mockResolvedValue('OK'),
    del: jest.fn().mockResolvedValue(0),
    get: jest.fn().mockResolvedValue(null),
    exists: jest.fn().mockResolvedValue(0),
    incr: jest.fn().mockResolvedValue(1),
  };

  try {
    expect(await keepCeviDatabaseSessionAlive(payload, flags)).toBe('alive');
    expect(cookies).toEqual(['_session_id=abc']);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
