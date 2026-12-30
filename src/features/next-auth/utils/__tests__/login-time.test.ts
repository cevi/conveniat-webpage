import type { JWT } from 'next-auth/jwt';

// `next-auth` is ESM-only and cannot be imported for a value under Jest.
jest.mock('next-auth', () => ({ customFetch: Symbol('customFetch') }));
jest.mock('next/server', () => ({ after: jest.fn() }));
jest.mock('payload', () => ({ getPayload: jest.fn() }));
jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('undici', () => ({ Agent: jest.fn(), setGlobalDispatcher: jest.fn() }));
// Without Redis every refresh runs in this process, which is what these tests look at.
jest.mock('@/lib/db/redis', () => ({
  redis: { get: (): Promise<never> => Promise.reject(new Error('Redis is not part of this test')) },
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
    ADMIN_RIGHTS_LIFETIME_HOURS: 8,
    CEVIDB_GROUP_FULL_ADMIN: [541],
    CEVIDB_GROUP_WEB_CORE_TEAM: [105],
    CEVIDB_GROUP_TRANSLATION_TEAM: [106],
    CEVIDB_GROUP_PROGRAM_TEAM: [107],
    BILLING_ADMIN_GROUP_ID: [900],
    CEVIDB_GROUP_MATERIAL_TEAM: [108],
    CEVIDB_GROUP_HOF_DASHBOARD_REVIEWERS: [109],
    CEVIDB_GROUP_SAFETY_TEAM: [110],
    CEVIDB_GROUP_LVZ: [111],
    CEVIDB_GROUP_HELPER_POOL: [112],
    CEVIDB_GROUP_EMERGENCY_CENTER: [113],
    CEVIDB_GROUP_INTERNATIONAL_TEAM: [114],
    CEVIDB_GROUP_REGION_MANAGERS: [],
  },
}));

import { authOptions } from '@/features/next-auth/utils/next-auth-config';
import {
  EMERGENCY_HANDLER_ROLES,
  hasAccessToThisUser,
  MATERIAL_DEPOT_ROLES,
  WRISTBAND_READER_ROLES,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import type { Session } from 'next-auth';
import { getPayload } from 'payload';

type JwtCallback = (parameters: {
  token: JWT;
  account?: Record<string, unknown>;
  profile?: Record<string, unknown>;
}) => Promise<JWT | null>;
type SessionCallback = (parameters: { session: Session; token: JWT }) => Session;
const jwt = authOptions.callbacks?.jwt as unknown as JwtCallback;
const session = authOptions.callbacks?.session as unknown as SessionCallback;

const nowSeconds = (): number => Math.floor(Date.now() / 1000);
const USER_ID = '665f1c2ab9d4e80012a3b4c5';

const PROFILE = {
  id: 4711,
  email: 'mia@example.com',
  first_name: 'Mia',
  last_name: 'Muster',
  nickname: 'Fuchs',
  roles: [{ group_id: 541 }],
};

const answer = (status: number, body: unknown): Response =>
  ({
    ok: status >= 200 && status < 300,
    status,
    text: () => Promise.resolve(JSON.stringify(body)),
    json: () => Promise.resolve(body),
  }) as unknown as Response;

describe('the time of the login with Cevi.DB', () => {
  beforeEach(() => {
    const stored = { id: USER_ID, cevi_db_uuid: 4711, email: PROFILE.email, groups: [] };
    jest.mocked(getPayload).mockResolvedValue({
      find: jest.fn().mockResolvedValue({ totalDocs: 1, docs: [stored] }),
      update: jest.fn().mockResolvedValue(stored),
      create: jest.fn().mockResolvedValue(stored),
      jobs: { queue: jest.fn() },
    } as unknown as Awaited<ReturnType<typeof getPayload>>);
    globalThis.fetch = jest.fn((url: string) =>
      Promise.resolve(
        url.endsWith('/oauth/token')
          ? answer(200, { access_token: 'new-access-token', expires_in: 7200 })
          : answer(200, PROFILE),
      ),
    ) as unknown as typeof fetch;
  });

  it('is kept by a login', async () => {
    const token = await jwt({
      token: {},
      account: {
        access_token: 'access',
        refresh_token: 'refresh',
        expires_at: nowSeconds() + 7200,
      },
      profile: PROFILE,
    });

    expect(token?.signed_in_at).toBeGreaterThanOrEqual(nowSeconds() - 1);
  });

  it('stays the same when the access token is refreshed', async () => {
    const loggedInAt = nowSeconds() - 5 * 60 * 60;

    const refreshed = await jwt({
      token: {
        uuid: USER_ID,
        cevi_db_uuid: 4711,
        group_ids: [541],
        access_token: 'old-access-token',
        refresh_token: 'refresh-token',
        expires_at: nowSeconds() - 60,
        signed_in_at: loggedInAt,
      },
    });

    expect(refreshed?.access_token).toBe('new-access-token');
    expect(refreshed?.signed_in_at).toBe(loggedInAt);
  });

  it('is not made up by a refresh of a token that never had it', async () => {
    const refreshed = await jwt({
      token: {
        uuid: USER_ID,
        cevi_db_uuid: 4711,
        group_ids: [541],
        access_token: 'old-access-token',
        refresh_token: 'refresh-token-of-an-old-session',
        expires_at: nowSeconds() - 60,
      },
    });

    expect(refreshed?.access_token).toBe('new-access-token');
    expect(refreshed?.signed_in_at).toBeUndefined();
  });

  it('reaches the session', () => {
    const result = session({
      session: { user: {}, expires: '' },
      token: { uuid: USER_ID, cevi_db_uuid: 4711, signed_in_at: 1_800_000_000 },
    });

    expect(result.user.signed_in_at).toBe(1_800_000_000);
  });
});

const HOF_GROUP = 4242;

/** What the session holds for somebody in `groupIds` who logged in `hoursAgo`. */
const sessionOf = (groupIds: number[], hoursAgo: number): Session['user'] =>
  session({
    session: { user: {}, expires: '' },
    token: {
      uuid: USER_ID,
      cevi_db_uuid: 4711,
      group_ids: groupIds,
      signed_in_at: nowSeconds() - hoursAgo * 60 * 60,
    },
  }).user;

describe('the session after the admin rights expired', () => {
  it('keeps every group within the lifetime', () => {
    const user = sessionOf([541, HOF_GROUP], 7);

    expect(user.group_ids).toEqual([541, HOF_GROUP]);
    expect(user.admin_rights_expired).toBe(false);
  });

  it('lacks the admin groups afterwards, so the app checks see a participant', () => {
    const user = sessionOf([541, HOF_GROUP], 9);

    expect(user.group_ids).toEqual([HOF_GROUP]);
    expect(user.admin_rights_expired).toBe(true);
    const holder = { group_ids: user.group_ids ?? [] };
    expect(hasAccessToThisUser({ user: holder, requiredRoles: WRISTBAND_READER_ROLES })).toBe(
      false,
    );
    expect(hasAccessToThisUser({ user: holder, requiredRoles: MATERIAL_DEPOT_ROLES })).toBe(false);
  });

  it('keeps the Einsatzzentrale handling alerts', () => {
    const user = sessionOf([541, 113], 30);

    const holder = { group_ids: user.group_ids ?? [] };
    expect(hasAccessToThisUser({ user: holder, requiredRoles: EMERGENCY_HANDLER_ROLES })).toBe(
      true,
    );
    expect(hasAccessToThisUser({ user: holder, requiredRoles: WRISTBAND_READER_ROLES })).toBe(true);
  });

  it('does not ask a participant to log in again', () => {
    expect(sessionOf([HOF_GROUP], 30).admin_rights_expired).toBe(false);
  });
});
