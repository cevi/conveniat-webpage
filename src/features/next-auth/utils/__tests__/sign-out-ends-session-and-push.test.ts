import type { JWT } from 'next-auth/jwt';

// `next-auth` is ESM-only and cannot be imported for a value under Jest.
jest.mock('next-auth', () => ({ customFetch: Symbol('customFetch') }));
const mockDelete = jest.fn();
jest.mock('payload', () => ({
  getPayload: (): Promise<{ delete: jest.Mock }> => Promise.resolve({ delete: mockDelete }),
}));
jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('undici', () => ({ Agent: jest.fn(), setGlobalDispatcher: jest.fn() }));
let deviceCookie: string | undefined;
jest.mock('next/headers', () => ({
  cookies: (): Promise<{ get: (name: string) => { value: string } | undefined }> =>
    Promise.resolve({
      get: (name) =>
        name === 'signing-out-device' && deviceCookie !== undefined
          ? { value: deviceCookie }
          : undefined,
    }),
}));
const store = new Map<string, string>();
let isRedisDown = false;
jest.mock('@/lib/db/redis', () => ({
  redis: {
    exists: (key: string): Promise<number> =>
      isRedisDown
        ? Promise.reject(new Error('ECONNREFUSED'))
        : Promise.resolve(store.has(key) ? 1 : 0),
    set: (key: string, value: string): Promise<'OK'> => {
      if (isRedisDown) return Promise.reject(new Error('ECONNREFUSED'));
      store.set(key, value);
      return Promise.resolve('OK');
    },
  },
}));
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
    CEVI_DB_REFRESH_TOKEN_LIFETIME_DAYS: 7,
  },
}));

import { authOptions } from '@/features/next-auth/utils/next-auth-config';

const signOut = authOptions.events?.signOut as unknown as (message: {
  token: JWT | null;
}) => Promise<void>;
const checkSession = authOptions.callbacks?.jwt as unknown as (parameters: {
  token: JWT;
}) => Promise<JWT | null>;

const session = (id: string): JWT => ({
  uuid: 'user-1',
  session_id: id,
  access_token: 'access-token',
  refresh_token: 'refresh-token',
  expires_at: Math.floor(Date.now() / 1000) + 3600,
});

describe('a sign out that reached the server', () => {
  beforeEach(() => {
    store.clear();
    isRedisDown = false;
    deviceCookie = 'device-1';
    mockDelete.mockReset().mockResolvedValue({ docs: [{ id: 'sub-1' }] });
    globalThis.fetch = jest.fn(() => Promise.resolve(new Response('{}', { status: 200 })));
  });

  it("ends the user's push subscriptions on the device that signs out", async () => {
    await signOut({ token: session('phone') });

    expect(mockDelete).toHaveBeenCalledTimes(1);
    expect(mockDelete).toHaveBeenCalledWith({
      collection: 'push-notification-subscriptions',
      where: { and: [{ user: { equals: 'user-1' } }, { deviceId: { equals: 'device-1' } }] },
    });
  });

  it.each([undefined, ' '])('ends no subscription when the device is %p', async (cookie) => {
    deviceCookie = cookie;

    await signOut({ token: session('phone') });

    expect(mockDelete).not.toHaveBeenCalled();
  });

  // The browser still has its cookie when the answer is lost. Were it accepted, the next page
  // load would register the phone for push again.
  it('ends the session although its cookie comes back, and no other one of the user', async () => {
    await expect(checkSession({ token: session('phone') })).resolves.not.toBeNull();

    await signOut({ token: session('phone') });

    await expect(checkSession({ token: session('phone') })).resolves.toBeNull();
    await expect(checkSession({ token: session('laptop') })).resolves.not.toBeNull();
  });

  // Each replica trusts its last look at a session for a minute, and the phone may reach another
  // one than the one that signed it out.
  it('ends the session on a replica that saw it just before', async () => {
    await checkSession({ token: session('tablet') });

    store.set('auth:revoked-session:tablet', '1');

    await expect(checkSession({ token: session('tablet') })).resolves.toBeNull();
  });

  it('still revokes the tokens when the release fails and Redis is down', async () => {
    isRedisDown = true;
    mockDelete.mockRejectedValue(new Error('no database'));

    await expect(signOut({ token: session('phone') })).resolves.toBeUndefined();

    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    await expect(checkSession({ token: session('phone') })).resolves.not.toBeNull();
  });
});
