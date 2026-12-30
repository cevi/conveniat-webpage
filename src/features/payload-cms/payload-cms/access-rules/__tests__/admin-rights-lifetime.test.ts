jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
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
jest.mock('@/utils/auth', () => ({ auth: jest.fn(), getCachedSession: jest.fn() }));

import { setAccessGrants } from '@/features/payload-cms/payload-cms/access-rules/access-grants';
import {
  answerMeWithActingGroups,
  holdsExpiredAdminRights,
} from '@/features/payload-cms/payload-cms/access-rules/admin-rights-lifetime';
import {
  canEditEmergencyInfo,
  canOpenAdminPanel,
  EMERGENCY_HANDLER_ROLES,
  hasAccessToThis,
  hasEditorialAccess,
  isFullAdmin,
  Roles,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import type { HitobitoNextAuthUser } from '@/types/hitobito-next-auth-user';
import { getCachedSession } from '@/utils/auth';
import { getAuthenticateUsingCeviDB } from '@/utils/auth-helpers';
import type { BasePayload, PayloadRequest } from 'payload';

const FULL_ADMIN = 541;
const WEB_CORE_TEAM = 105;
const EMERGENCY_CENTER = 113;
const HOF_GROUP = 4242;
const GROUP_WITH_ENTRY = 777;

const HOUR = 60 * 60;
const nowSeconds = (): number => Math.floor(Date.now() / 1000);

const group = (
  id: number,
): { id: number; name: string; role_name: string; role_class: string } => ({
  id,
  name: `Gruppe ${id}`,
  role_name: 'Mitglied',
  role_class: 'Group::Member',
});

const USER_ID = '665f1c2ab9d4e80012a3b4c5';

/** The session of somebody in `groupIds`, logged in `hoursAgo`; `undefined` for an old token. */
const sessionUser = (groupIds: number[], hoursAgo: number | undefined): HitobitoNextAuthUser => ({
  uuid: USER_ID,
  group_ids: groupIds,
  email: 'admin@example.com',
  name: 'Mia Muster',
  ...(hoursAgo === undefined ? {} : { signed_in_at: nowSeconds() - hoursAgo * HOUR }),
});

/** The user Payload acts with for a request of that session, and the stored user. */
const authenticate = async (
  groupIds: number[],
  hoursAgo?: number,
): Promise<{ req: PayloadRequest; stored: { groups: { id: number }[] } }> => {
  const stored = { id: USER_ID, groups: groupIds.map((id) => group(id)) };
  jest.mocked(getCachedSession).mockResolvedValue({
    user: sessionUser(groupIds, hoursAgo),
    expires: '',
  });
  const payload = {
    find: jest.fn().mockResolvedValue({ docs: [stored] }),
  } as unknown as BasePayload;
  const { user } = await getAuthenticateUsingCeviDB({
    payload,
    headers: new Headers(),
    strategyName: 'cevi-db',
  });
  return { req: { user } as unknown as PayloadRequest, stored };
};

afterEach(() => setAccessGrants([]));

describe('the admin rights in Payload after a login', () => {
  it('stay with a full admin who logged in 7 hours ago', async () => {
    const { req } = await authenticate([FULL_ADMIN], 7);

    expect(isFullAdmin({ req })).toBe(true);
    expect(canOpenAdminPanel({ req })).toBe(true);
  });

  it('end for a full admin who logged in 9 hours ago', async () => {
    const { req } = await authenticate([FULL_ADMIN, HOF_GROUP], 9);

    expect(isFullAdmin({ req })).toBe(false);
    expect(canOpenAdminPanel({ req })).toBe(false);
  });

  it('end for the web core team as well', async () => {
    const { req } = await authenticate([WEB_CORE_TEAM], 9);

    expect(hasEditorialAccess({ req })).toBe(false);
  });

  it('are not given by a token from before the login time was kept', async () => {
    const { req } = await authenticate([FULL_ADMIN]);

    expect(isFullAdmin({ req })).toBe(false);
  });

  it('keep the groups without an expiring right, like the Hof', async () => {
    const { req } = await authenticate([FULL_ADMIN, HOF_GROUP], 9);

    expect((req.user as unknown as { groups: { id: number }[] }).groups).toEqual([
      group(HOF_GROUP),
    ]);
  });

  it('leave the stored user as it is', async () => {
    const { stored } = await authenticate([FULL_ADMIN, HOF_GROUP], 9);

    expect(stored.groups.map(({ id }) => id)).toEqual([FULL_ADMIN, HOF_GROUP]);
  });

  it('keep the Einsatzzentrale on duty at night', async () => {
    const { req } = await authenticate([FULL_ADMIN, EMERGENCY_CENTER], 30);

    expect(hasAccessToThis({ req, requiredRoles: EMERGENCY_HANDLER_ROLES })).toBe(true);
    expect(canOpenAdminPanel({ req })).toBe(true);
    expect(canEditEmergencyInfo({ req })).toBe(false);
  });

  it('end for a group that a full admin gave a single collection', async () => {
    setAccessGrants([
      { kind: 'entry', groupId: GROUP_WITH_ENTRY, entry: 'collections/forms', level: 'view' },
    ]);

    const recent = await authenticate([GROUP_WITH_ENTRY], 1);
    const old = await authenticate([GROUP_WITH_ENTRY], 9);

    expect(canOpenAdminPanel({ req: recent.req })).toBe(true);
    expect(canOpenAdminPanel({ req: old.req })).toBe(false);
  });

  it('end whole for a group that holds an expiring role and one that does not', async () => {
    setAccessGrants([{ kind: 'role', groupId: EMERGENCY_CENTER, role: Roles.WebCoreTeam }]);

    const { req } = await authenticate([EMERGENCY_CENTER], 9);

    expect(hasAccessToThis({ req, requiredRoles: EMERGENCY_HANDLER_ROLES })).toBe(false);
    expect(hasEditorialAccess({ req })).toBe(false);
  });

  it('end for a role a full admin gave a group', async () => {
    setAccessGrants([{ kind: 'role', groupId: GROUP_WITH_ENTRY, role: Roles.WebCoreTeam }]);

    const recent = await authenticate([GROUP_WITH_ENTRY], 1);
    const old = await authenticate([GROUP_WITH_ENTRY], 9);

    expect(hasEditorialAccess({ req: recent.req })).toBe(true);
    expect(hasEditorialAccess({ req: old.req })).toBe(false);
  });

  it('end exactly when the lifetime is over', async () => {
    const justBefore = await authenticate([FULL_ADMIN], 8 - 1 / HOUR);
    const atTheEnd = await authenticate([FULL_ADMIN], 8);

    expect(isFullAdmin({ req: justBefore.req })).toBe(true);
    expect(isFullAdmin({ req: atTheEnd.req })).toBe(false);
  });

  it('are asked back for by whoever held them, and only by them', () => {
    expect(holdsExpiredAdminRights([FULL_ADMIN], nowSeconds() - 9 * HOUR, nowSeconds())).toBe(true);
    expect(holdsExpiredAdminRights([FULL_ADMIN], nowSeconds() - HOUR, nowSeconds())).toBe(false);
    expect(
      holdsExpiredAdminRights([EMERGENCY_CENTER, HOF_GROUP], nowSeconds() - 9 * HOUR, nowSeconds()),
    ).toBe(false);
  });
});

describe('/api/users/me after the lifetime', () => {
  it('answers with the groups the request acts with, not the stored ones', async () => {
    const { req } = await authenticate([FULL_ADMIN, HOF_GROUP], 9);
    const stored = { user: { id: USER_ID, groups: [group(FULL_ADMIN), group(HOF_GROUP)] } };

    const answer = (await answerMeWithActingGroups({
      req,
      response: stored,
    } as unknown as Parameters<typeof answerMeWithActingGroups>[0])) as typeof stored;

    expect(answer.user.groups).toEqual([group(HOF_GROUP)]);
  });
});
