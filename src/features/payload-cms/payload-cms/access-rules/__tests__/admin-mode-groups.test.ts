jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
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

import {
  getGrantedLevel,
  setAccessGrants,
} from '@/features/payload-cms/payload-cms/access-rules/access-grants';
import {
  getActingGroupIds,
  getActingPayloadGroups,
  holdsAdminModeRole,
} from '@/features/payload-cms/payload-cms/access-rules/admin-mode-groups';
import {
  canOpenAdminPanel,
  EDITOR_ROLES,
  getActingRoles,
  getUserGroups,
  hasAccessToThis,
  hasAccessToThisUser,
  HOF_DASHBOARD_REVIEWER_ROLES,
  lacksOnlyAdminMode,
  MATERIAL_DEPOT_ROLES,
  Roles,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import type { PayloadRequest } from 'payload';

const HOF_GROUP = 4412;
const GRANTED_GROUP = 700;

beforeEach(() => {
  setAccessGrants([
    { kind: 'entry', groupId: GRANTED_GROUP, entry: 'collections/blog', level: 'edit' },
  ]);
});

describe('what admin mode opens in the app', () => {
  it('keeps the duties and the memberships, and leaves the office roles for admin mode', () => {
    const groups = [541, 105, 106, 107, 900, GRANTED_GROUP, 108, 110, 111, 112, 113, HOF_GROUP];
    expect(getActingGroupIds(groups, false)).toEqual([108, 110, 111, 112, 113, HOF_GROUP]);
    expect(getActingGroupIds(groups, true)).toEqual(groups);
  });
});

describe('what admin mode opens in Payload', () => {
  it('leaves out every group of the admin panel, duties included, until admin mode', () => {
    const groups = [541, 108, 110, 111, 112, 113, GRANTED_GROUP, 109, HOF_GROUP].map((id) => ({
      id,
    }));
    expect(getActingPayloadGroups(groups, false).map(({ id }) => id)).toEqual([109, HOF_GROUP]);
    expect(getActingPayloadGroups(groups, true)).toEqual(groups);
  });
});

describe('who admin mode is for', () => {
  it('is for every role of the admin panel and the office, not for a participant or a reviewer', () => {
    expect(holdsAdminModeRole([113])).toBe(true);
    expect(holdsAdminModeRole([GRANTED_GROUP])).toBe(true);
    expect(holdsAdminModeRole([541])).toBe(true);
    expect(holdsAdminModeRole([109, HOF_GROUP])).toBe(false);
  });
});

const sessionUser = (groupIds: number[]): { group_ids: number[]; member_group_ids: number[] } => ({
  group_ids: getActingGroupIds(groupIds, false),
  member_group_ids: groupIds,
});
const requestOf = (groupIds: number[]): PayloadRequest =>
  ({
    user: {
      groups: getActingPayloadGroups(
        groupIds.map((id) => ({ id })),
        false,
      ),
      member_groups: groupIds.map((id) => ({ id })),
    },
  }) as unknown as PayloadRequest;

describe('a group that holds a duty or reviews the Hof dashboard, and more on top', () => {
  // like Infrastruktur: the depot and the Hof dashboard, and the camp map as a single entry
  const INFRASTRUCTURE = [108, 109];

  beforeEach(() => {
    setAccessGrants(
      INFRASTRUCTURE.map((groupId) => ({
        kind: 'entry',
        groupId,
        entry: 'collections/camp-map-annotations',
        level: 'manage',
      })),
    );
  });

  it('keeps both in the app without admin mode', () => {
    const user = sessionUser(INFRASTRUCTURE);
    expect(hasAccessToThisUser({ user, requiredRoles: HOF_DASHBOARD_REVIEWER_ROLES })).toBe(true);
    expect(hasAccessToThisUser({ user, requiredRoles: MATERIAL_DEPOT_ROLES })).toBe(true);
  });

  it('reads the files of the Höfe, and neither the map nor the depot setup, in Payload', () => {
    const request = requestOf(INFRASTRUCTURE);
    expect(hasAccessToThis({ req: request, requiredRoles: HOF_DASHBOARD_REVIEWER_ROLES })).toBe(
      true,
    );
    expect(hasAccessToThis({ req: request, requiredRoles: MATERIAL_DEPOT_ROLES })).toBe(false);
    expect(canOpenAdminPanel({ req: request })).toBe(false);
    const groupIds = getUserGroups(request.user).map(({ id }) => id);
    expect(getGrantedLevel(groupIds, 'collections/camp-map-annotations')).toBeUndefined();
  });

  it('keeps the review of a group that also holds an office role, and not the office role', () => {
    setAccessGrants([{ kind: 'role', groupId: 107, role: Roles.HofDashboardReviewer }]);
    const user = sessionUser([107]);
    expect(hasAccessToThisUser({ user, requiredRoles: HOF_DASHBOARD_REVIEWER_ROLES })).toBe(true);
    expect(hasAccessToThisUser({ user, requiredRoles: EDITOR_ROLES })).toBe(false);
    expect(getActingRoles(requestOf([107]).user)).toEqual([Roles.HofDashboardReviewer]);
  });

  it.each([541, 105, 106, 107, 900])('gives the office group %i nothing', (groupId) => {
    const requiredRoles = Object.values(Roles);
    expect(hasAccessToThisUser({ user: sessionUser([groupId]), requiredRoles })).toBe(false);
    expect(hasAccessToThis({ req: requestOf([groupId]), requiredRoles })).toBe(false);
  });
});

const lacksIt = (user: { group_ids: number[]; member_group_ids: number[] }): boolean =>
  lacksOnlyAdminMode({ user, requiredRoles: HOF_DASHBOARD_REVIEWER_ROLES });

describe('who is told to start admin mode', () => {
  it('tells a full admin without it, and not one who has it', () => {
    expect(lacksIt(sessionUser([541]))).toBe(true);
    expect(lacksIt({ group_ids: [541], member_group_ids: [541] })).toBe(false);
  });

  it('tells nobody whom admin mode would not help, or who needs none', () => {
    expect(lacksIt(sessionUser([HOF_GROUP]))).toBe(false);
    expect(lacksIt(sessionUser([106]))).toBe(false);
    expect(lacksIt(sessionUser([109]))).toBe(false);
  });
});
