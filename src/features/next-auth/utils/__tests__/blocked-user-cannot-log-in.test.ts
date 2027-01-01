import type { JWT } from 'next-auth/jwt';

// `next-auth` is ESM-only and cannot be imported for a value under Jest.
jest.mock('next-auth', () => ({ customFetch: Symbol('customFetch') }));
jest.mock('payload', () => ({ getPayload: jest.fn() }));
jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('undici', () => ({ Agent: jest.fn(), setGlobalDispatcher: jest.fn() }));
jest.mock('@/lib/db/redis', () => ({
  redis: {
    exists: (): Promise<number> => Promise.resolve(0),
    set: (): Promise<string> => Promise.resolve('OK'),
  },
}));
const BLOCKED_PERSON = 4711;
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: {
    userBlock: {
      findMany: (): unknown => Promise.resolve([{ ceviDbUuid: BLOCKED_PERSON }]),
    },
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
type SignInCallback = (parameters: { profile: { id: unknown } }) => Promise<boolean | string>;
const signIn = authOptions.callbacks?.signIn as unknown as SignInCallback;

const sessionOf = (ceviDatabaseId: number): JWT => ({
  uuid: '665f1c2ab9d4e80012a3b4c5',
  cevi_db_uuid: ceviDatabaseId,
  group_ids: [541],
  access_token: 'access-token',
  refresh_token: 'refresh-token',
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  session_id: `session-of-${ceviDatabaseId}`,
});

describe('somebody a full admin blocked', () => {
  const fetchMock = jest.fn<Promise<Response>, unknown[]>(() =>
    Promise.resolve(new Response(null)),
  );

  beforeEach(() => {
    fetchMock.mockClear();
    globalThis.fetch = fetchMock;
  });

  it('loses a running session, and its refresh token goes back to Cevi.DB', async () => {
    expect(await jwt({ token: sessionOf(BLOCKED_PERSON) })).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fetchMock).toHaveBeenCalledWith('https://cevi.db.test/oauth/revoke', expect.anything());
  });

  // Cevi.DB sends the id as a string in some cases
  it.each([BLOCKED_PERSON, String(BLOCKED_PERSON)])(
    'is sent to the page that says so at a login (%p)',
    async (id) => {
      expect(await signIn({ profile: { id } })).toBe('/login?error=blocked');
    },
  );

  it('leaves everybody else in', async () => {
    const token = sessionOf(42);
    expect(await jwt({ token })).toBe(token);
    expect(await signIn({ profile: { id: 42 } })).toBe(true);
  });
});
