import type { JWT } from 'next-auth/jwt';

// `next-auth` is ESM-only and cannot be imported for a value under Jest.
jest.mock('next-auth', () => ({ customFetch: Symbol('customFetch') }));
jest.mock('payload', () => ({ getPayload: jest.fn() }));
jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('undici', () => ({ Agent: jest.fn(), setGlobalDispatcher: jest.fn() }));
const mockRevoked = new Set<string>();
jest.mock('@/lib/db/redis', () => ({
  redis: {
    exists: (key: string): Promise<number> =>
      Promise.resolve(mockRevoked.has(key.replace('auth:revoked-session:', '')) ? 1 : 0),
  },
}));
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    HITOBITO_BASE_URL: 'https://cevi.db.test',
    HITOBITO_FORWARD_URL: 'https://cevi.db.test',
    CEVI_DB_CLIENT_ID: 'client',
    CEVI_DB_CLIENT_SECRET: 'secret',
    CEVI_DB_REFRESH_TOKEN_LIFETIME_DAYS: 21,
  },
}));

import { authOptions } from '@/features/next-auth/utils/next-auth-config';

type JwtCallback = (parameters: { token: JWT }) => Promise<JWT | null>;
const jwt = authOptions.callbacks?.jwt as unknown as JwtCallback;

const validToken = (sessionId: string): JWT => ({
  uuid: '665f1c2ab9d4e80012a3b4c5',
  cevi_db_uuid: 4711,
  group_ids: [541],
  access_token: 'access-token',
  refresh_token: 'refresh-token',
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  session_id: sessionId,
});

describe('a session reported as not its owner', () => {
  const fetchMock = jest.fn<Promise<Response>, unknown[]>(() =>
    Promise.resolve(new Response(null)),
  );

  beforeEach(() => {
    fetchMock.mockClear();
    globalThis.fetch = fetchMock;
  });

  it('ends at its next request and gives its refresh token back to Cevi.DB', async () => {
    mockRevoked.add('stolen');
    expect(await jwt({ token: validToken('stolen') })).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fetchMock).toHaveBeenCalledWith('https://cevi.db.test/oauth/revoke', expect.anything());
  });

  it('leaves every other session as it is', async () => {
    const token = validToken('own');
    expect(await jwt({ token })).toBe(token);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
