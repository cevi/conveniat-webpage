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

import { setAccessGrants } from '@/features/payload-cms/payload-cms/access-rules/access-grants';
import {
  getActingGroupIds,
  getActingPayloadGroups,
  holdsAdminModeRole,
} from '@/features/payload-cms/payload-cms/access-rules/admin-mode-groups';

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
