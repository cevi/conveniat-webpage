// `next-auth` is ESM-only and cannot be imported for a value under Jest.
jest.mock('next-auth', () => ({ customFetch: Symbol.for('customFetch') }));
jest.mock('payload', () => ({ getPayload: jest.fn() }));
jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('undici', () => ({ Agent: jest.fn(), setGlobalDispatcher: jest.fn() }));
jest.mock('@/lib/db/redis', () => ({ redis: {} }));
jest.mock('@/utils/server-logger', () => ({
  createLogger: (): Record<string, jest.Mock> => ({
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  }),
}));
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    HITOBITO_BASE_URL: 'https://cevi.db.test',
    HITOBITO_FORWARD_URL: 'https://cevi.db.test',
    CEVI_DB_CLIENT_ID: 'client',
    CEVI_DB_CLIENT_SECRET: 'secret',
  },
}));

import { authOptions } from '@/features/next-auth/utils/next-auth-config';

interface Provider {
  userinfo: { request: (context: { tokens: { access_token: string } }) => Promise<unknown> };
  [key: symbol]: typeof fetch;
}
const provider = authOptions.providers[0] as unknown as Provider;

const fetchError = (code: string): TypeError =>
  new TypeError('fetch failed', { cause: Object.assign(new Error(code), { code }) });

/** An answer whose connection breaks after the headers and the first bytes. */
const cutOffResponse = (): Response =>
  new Response(
    new ReadableStream({
      start(controller): void {
        controller.enqueue(new TextEncoder().encode('{"id":'));
        controller.error(fetchError('ECONNRESET'));
      },
    }),
  );

const fetchMock = jest.fn<Promise<Response>, [string, RequestInit?]>();

/** Lets the pauses between two attempts pass at once. */
const settle = async <T>(request: Promise<T>): Promise<PromiseSettledResult<T>> => {
  const settled = Promise.allSettled([request]);
  await jest.runAllTimersAsync();
  const [result] = await settled;
  return result;
};

beforeEach(() => {
  jest.useFakeTimers();
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

afterEach(() => {
  jest.useRealTimers();
});

describe('exchanging the code for a token', () => {
  const body = new URLSearchParams({ grant_type: 'authorization_code', code: 'the-code' });
  const exchangeCode = (): Promise<Response> => {
    const customFetch = provider[Symbol.for('customFetch')] as typeof fetch;
    return customFetch('https://cevi.db.test/oauth/token', { method: 'POST', body });
  };

  it.each(['ECONNRESET', 'UND_ERR_SOCKET'])('sends the code again after %s', async (code) => {
    fetchMock.mockRejectedValueOnce(fetchError(code));
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 200 }));

    const result = await settle(exchangeCode());

    expect(result).toMatchObject({ status: 'fulfilled', value: { status: 200 } });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]?.[1]?.body).toBe(body);
  });

  it('gives up after the second reset', async () => {
    fetchMock.mockRejectedValue(fetchError('ECONNRESET'));

    expect(await settle(exchangeCode())).toMatchObject({ status: 'rejected' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('sends the code once when Cevi.DB does not answer in time', async () => {
    fetchMock.mockRejectedValue(fetchError('UND_ERR_HEADERS_TIMEOUT'));

    expect(await settle(exchangeCode())).toMatchObject({ status: 'rejected' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('sends the code once when Cevi.DB refuses it', async () => {
    fetchMock.mockResolvedValue(new Response('{"error":"invalid_grant"}', { status: 400 }));

    expect(await settle(exchangeCode())).toMatchObject({ value: { status: 400 } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('fetching the profile', () => {
  it('asks again when the answer is cut off halfway', async () => {
    fetchMock.mockResolvedValueOnce(cutOffResponse());
    fetchMock.mockResolvedValueOnce(new Response('{"id":4711}'));

    const result = await settle(provider.userinfo.request({ tokens: { access_token: 'token' } }));

    expect(result).toEqual({ status: 'fulfilled', value: { id: 4711 } });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
