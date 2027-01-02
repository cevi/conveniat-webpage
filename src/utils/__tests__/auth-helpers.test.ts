jest.mock('@/utils/auth', () => ({ getCachedSession: jest.fn() }));
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    APP_HOST_URL: 'https://conveniat27.example/',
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

import { getCachedSession } from '@/utils/auth';
import { getAuthenticateUsingCeviDB } from '@/utils/auth-helpers';
import type { AuthStrategyFunctionArgs, Payload, PayloadRequest } from 'payload';

const SIGNED_IN = {
  user: {
    uuid: '0123456789abcdef01234567',
    cevi_db_uuid: 4242,
    email: 'avp@cevi-uster.ch',
    name: 'Test AVP',
    group_ids: [],
  },
};

const warn = jest.fn();

const authenticate = async (
  payload: Partial<Payload> = {},
  request: { method?: string; headers?: Record<string, string> } = {},
): Promise<unknown> => {
  const headers = new Headers(request.headers);
  const result = await getAuthenticateUsingCeviDB({
    payload: { logger: { warn }, ...payload },
    headers,
    ...(request.method === undefined
      ? {}
      : { req: { method: request.method, headers } as unknown as PayloadRequest }),
  } as unknown as AuthStrategyFunctionArgs);
  return result.user;
};

/** A Payload user for the session above. */
const withEditor = (): Partial<Payload> => ({
  find: jest.fn().mockResolvedValue({ docs: [{ id: SIGNED_IN.user.uuid }] }),
});

beforeEach(() => {
  jest.clearAllMocks();
});

const sessionOf = (adminModeUntil?: number): unknown => ({
  user: {
    uuid: '0123456789abcdef01234567',
    cevi_db_uuid: 4242,
    email: 'admin@cevi-uster.ch',
    name: 'Test Admin',
    group_ids: [],
    ...(adminModeUntil === undefined ? {} : { admin_mode_until: adminModeUntil }),
  },
});

describe('getAuthenticateUsingCeviDB', () => {
  // Payload hands the value on through payload.auth(), whose callers tell a visitor who is not
  // signed in by `user === null`; an undefined user took them down the signed-in branch.
  it('reports a visitor without a session as no user, null', async () => {
    (getCachedSession as jest.Mock).mockResolvedValue(null);
    await expect(authenticate()).resolves.toBeNull();
  });

  it('reports a session without a Payload user as no user, null', async () => {
    (getCachedSession as jest.Mock).mockResolvedValue(SIGNED_IN);
    const find = jest.fn().mockResolvedValue({ docs: [] });
    await expect(authenticate({ find })).resolves.toBeNull();
    expect(find).toHaveBeenCalled();
  });

  describe('admin mode', () => {
    // a full admin who is also in the Einsatzzentrale, a Hof group and a region group
    const storedGroups = [{ id: 541 }, { id: 113 }, { id: 4412 }, { id: 109 }];
    const groupsOf = async (): Promise<number[]> => {
      const find = jest.fn().mockResolvedValue({ docs: [{ id: 'u1', groups: storedGroups }] });
      const user = (await authenticate({ find })) as { groups: { id: number }[] };
      return user.groups.map(({ id }) => id);
    };

    it('acts without any group of the admin panel until admin mode is started', async () => {
      (getCachedSession as jest.Mock).mockResolvedValue(sessionOf());
      await expect(groupsOf()).resolves.toEqual([4412, 109]);
    });

    it('still names every group of the person, for the roles that need no admin mode', async () => {
      (getCachedSession as jest.Mock).mockResolvedValue(sessionOf());
      const find = jest.fn().mockResolvedValue({ docs: [{ id: 'u1', groups: storedGroups }] });
      await expect(authenticate({ find })).resolves.toMatchObject({
        member_group_ids: [541, 113, 4412, 109],
      });
    });

    it('acts with every group in admin mode', async () => {
      (getCachedSession as jest.Mock).mockResolvedValue(sessionOf(1_900_000_000));
      await expect(groupsOf()).resolves.toEqual([541, 113, 4412, 109]);
    });
  });
});

describe('a request with the login cookie of an editor', () => {
  beforeEach(() => {
    (getCachedSession as jest.Mock).mockResolvedValue(SIGNED_IN);
  });

  it('acts as the editor when it changes something from a page of this site', async () => {
    const user = await authenticate(withEditor(), {
      method: 'POST',
      headers: { origin: 'https://conveniat27.example' },
    });
    expect(user).toMatchObject({ id: SIGNED_IN.user.uuid, collection: 'users' });
  });

  it.each([['https://other.example'], ['https://mail.conveniat27.example'], ['null']])(
    'acts as nobody when it changes something from %s, and says so at warn',
    async (origin) => {
      for (const method of ['POST', 'PATCH', 'DELETE']) {
        await expect(
          authenticate(withEditor(), { method, headers: { origin } }),
        ).resolves.toBeNull();
      }
      expect(warn).toHaveBeenCalledWith(
        expect.objectContaining({ 'http.request.header.origin': origin }),
        expect.any(String),
      );
    },
  );

  it('acts as the editor on a GET from another site, like a link to the admin panel', async () => {
    const user = await authenticate(withEditor(), {
      method: 'GET',
      headers: { origin: 'https://other.example', 'sec-fetch-site': 'cross-site' },
    });
    expect(user).toMatchObject({ id: SIGNED_IN.user.uuid });
  });

  it('acts as the editor without an Origin when the browser says it is the same origin', async () => {
    const user = await authenticate(withEditor(), {
      method: 'POST',
      headers: { 'sec-fetch-site': 'same-origin' },
    });
    expect(user).toMatchObject({ id: SIGNED_IN.user.uuid });
  });

  it.each([['same-site'], ['cross-site'], ['none']])(
    'acts as nobody without an Origin when the browser says %s',
    async (fetchSite) => {
      const user = await authenticate(withEditor(), {
        method: 'POST',
        headers: { 'sec-fetch-site': fetchSite },
      });
      expect(user).toBeNull();
    },
  );

  it('acts as the editor for a client that is no browser and sends neither header', async () => {
    await expect(authenticate(withEditor(), { method: 'POST' })).resolves.toMatchObject({
      id: SIGNED_IN.user.uuid,
    });
  });

  describe('without the method, as the admin panel and payload.auth() call it', () => {
    it('acts as nobody with an Origin of another site', async () => {
      await expect(
        authenticate(withEditor(), { headers: { origin: 'https://other.example' } }),
      ).resolves.toBeNull();
    });

    it('acts as the editor on a navigation from another site, which sends no Origin', async () => {
      await expect(
        authenticate(withEditor(), { headers: { 'sec-fetch-site': 'cross-site' } }),
      ).resolves.toMatchObject({ id: SIGNED_IN.user.uuid });
    });

    it('acts as the editor with the Origin of this site', async () => {
      await expect(
        authenticate(withEditor(), { headers: { origin: 'https://conveniat27.example' } }),
      ).resolves.toMatchObject({ id: SIGNED_IN.user.uuid });
    });
  });
});
