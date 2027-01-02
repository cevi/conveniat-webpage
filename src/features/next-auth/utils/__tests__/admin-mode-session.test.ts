import type { JWT } from 'next-auth/jwt';

// `next-auth` is ESM-only and cannot be imported for a value under Jest.
jest.mock('next-auth', () => ({ customFetch: Symbol('customFetch') }));
jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('undici', () => ({ Agent: jest.fn(), setGlobalDispatcher: jest.fn() }));
jest.mock('@/lib/db/redis', () => ({ redis: {} }));
jest.mock('@/utils/tracing-helpers', () => ({
  withSpan: (_name: string, function_: () => unknown): unknown => function_(),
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
    CEVIDB_GROUP_FULL_ADMIN: [541],
    CEVIDB_GROUP_WEB_CORE_TEAM: [105],
    CEVIDB_GROUP_TRANSLATION_TEAM: [106],
    CEVIDB_GROUP_PROGRAM_TEAM: [107],
    BILLING_ADMIN_GROUP_ID: [900],
    CEVIDB_GROUP_MATERIAL_TEAM: [108],
    CEVIDB_GROUP_HOF_DASHBOARD_REVIEWERS: [109],
    CEVIDB_GROUP_SAFETY_TEAM: [110],
    CEVIDB_GROUP_LVZ: [111],
    CEVIDB_GROUP_EMERGENCY_CENTER: [113],
    CEVIDB_GROUP_HELPER_POOL: [112],
    CEVIDB_GROUP_INTERNATIONAL_TEAM: [114],
    CEVIDB_GROUP_LOGISTICS_TEAM: [115],
    CEVIDB_GROUP_REGION_MANAGERS: [],
  },
}));
jest.mock('@/features/next-auth/login-audit/session-audit', () => ({
  auditLogin: (token: unknown): unknown => token,
  auditSessionEnd: jest.fn(),
  noteCallbackError: jest.fn(),
}));
jest.mock('@/features/next-auth/login-audit/revoked-sessions', () => ({
  isSessionRevoked: (): Promise<boolean> => Promise.resolve(false),
  isFirstEndOfRevokedSession: (): Promise<boolean> => Promise.resolve(true),
  revokeSession: jest.fn(),
}));
jest.mock('@/features/next-auth/admin-mode/admin-mode', () => ({
  openAdminModeOfLogin: jest.fn(),
  findAdminSessionOfToken: jest.fn(),
  endAdminModeOfToken: jest.fn(() => Promise.resolve()),
}));

const STORED_USER = {
  id: '665f1c2ab9d4e80012a3b4c5',
  cevi_db_uuid: 4711,
  email: 'pia@cevi-uster.ch',
  fullName: 'Pia Muster',
  nickname: null,
  groups: [{ id: 541, name: 'Admins', role_name: 'Mitglied', role_class: 'Group::Member' }],
};
jest.mock('payload', () => ({
  getPayload: (): Promise<unknown> =>
    Promise.resolve({ find: () => Promise.resolve({ docs: [STORED_USER], totalDocs: 1 }) }),
}));

import { authOptions } from '@/features/next-auth/utils/next-auth-config';
import type { Session } from 'next-auth';

const { openAdminModeOfLogin, findAdminSessionOfToken, endAdminModeOfToken } = jest.requireMock<{
  openAdminModeOfLogin: jest.Mock;
  findAdminSessionOfToken: jest.Mock;
  endAdminModeOfToken: jest.Mock;
}>('@/features/next-auth/admin-mode/admin-mode');

type JwtCallback = (parameters: {
  token: JWT;
  account?: unknown;
  profile?: unknown;
  trigger?: string;
  session?: unknown;
}) => Promise<JWT | null>;
type SessionCallback = (parameters: { session: Session; token: JWT }) => Promise<Session>;
type SignOutEvent = (message: { token: JWT | null }) => Promise<void>;

const jwt = authOptions.callbacks?.jwt as unknown as JwtCallback;
const session = authOptions.callbacks?.session as unknown as SessionCallback;
const signOut = authOptions.events?.signOut as unknown as SignOutEvent;

const profile = {
  id: 4711,
  email: 'pia@cevi-uster.ch',
  first_name: 'Pia',
  last_name: 'Muster',
  nickname: null,
  roles: [
    { group_id: 541, group_name: 'Admins', role_name: 'Mitglied', role_class: 'Group::Member' },
  ],
};
const account = { access_token: 'access', refresh_token: 'refresh', expires_at: 4_000_000_000 };

// a full admin who is also in the Einsatzzentrale and in a Hof
const token = (overrides: Partial<JWT> = {}): JWT => ({
  uuid: STORED_USER.id,
  cevi_db_uuid: 4711,
  session_id: 'session-1',
  group_ids: [541, 113, 4412],
  access_token: 'access',
  refresh_token: 'refresh',
  expires_at: 4_000_000_000,
  ...overrides,
});

const emptySession = (): Session => ({ user: {}, expires: '2027-01-08T00:00:00Z' });

beforeEach(() => jest.clearAllMocks());

describe('a login that the admin panel asked for', () => {
  it('carries the id of the admin session it opened', async () => {
    openAdminModeOfLogin.mockResolvedValue('admin-1');
    const signedIn = await jwt({ token: {}, account, profile });

    expect(signedIn?.admin_session_id).toBe('admin-1');
    expect(openAdminModeOfLogin).toHaveBeenCalledWith(
      expect.objectContaining({ userId: STORED_USER.id, appSessionId: signedIn?.session_id }),
      [541],
    );
  });

  it('is an ordinary login when no admin session was opened', async () => {
    openAdminModeOfLogin.mockImplementation(() => Promise.resolve());
    const signedIn = await jwt({ token: {}, account, profile });
    expect(signedIn).not.toHaveProperty('admin_session_id');
  });
});

describe('the groups a session acts with', () => {
  it('lack the office roles without admin mode, and keep every membership', async () => {
    findAdminSessionOfToken.mockImplementation(() => Promise.resolve());
    const { user } = await session({ session: emptySession(), token: token() });

    expect(user.group_ids).toEqual([113, 4412]);
    expect(user.member_group_ids).toEqual([541, 113, 4412]);
    expect(user.admin_mode_until).toBeUndefined();
  });

  it('are all of them in admin mode, which says until when it lasts', async () => {
    findAdminSessionOfToken.mockResolvedValue({ expires: 1_800_000_000_000 });
    const { user } = await session({
      session: emptySession(),
      token: token({ admin_session_id: 'admin-1' }),
    });

    expect(user.group_ids).toEqual([541, 113, 4412]);
    expect(user.admin_mode_until).toBe(1_800_000_000);
  });
});

describe('ending admin mode', () => {
  it('keeps the app session and drops the admin session from its token', async () => {
    const updated = await jwt({
      token: token({ admin_session_id: 'admin-1' }),
      trigger: 'update',
      session: { endAdminMode: true },
    });

    expect(endAdminModeOfToken).toHaveBeenCalledWith(
      expect.objectContaining({ admin_session_id: 'admin-1' }),
      'ended',
    );
    expect(updated).toMatchObject({ session_id: 'session-1', refresh_token: 'refresh' });
    expect(updated).not.toHaveProperty('admin_session_id');
  });

  it('happens with the logout of the app session', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue({ ok: true });
    await signOut({ token: token({ admin_session_id: 'admin-1' }) });
    expect(endAdminModeOfToken).toHaveBeenCalledWith(
      expect.objectContaining({ admin_session_id: 'admin-1' }),
      'logout',
    );
  });
});
