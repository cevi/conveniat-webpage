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
jest.mock('payload', () => ({}));

import { isConceptAdmin, maySeeConcept } from '@/features/concepts/api/concept-viewer';
import type { ConceptPage } from '@/features/payload-cms/payload-types';

describe('who sees a concept page', () => {
  const sharedWithProgram: Pick<ConceptPage, 'audience'> = { audience: ['program-team'] };

  it('shows a page shared with a team to its members, with or without admin mode', () => {
    // the program team's group is an office group, left out of group_ids without admin mode
    expect(maySeeConcept(sharedWithProgram, { group_ids: [], member_group_ids: [107] })).toBe(true);
    expect(maySeeConcept(sharedWithProgram, { group_ids: [107], member_group_ids: [107] })).toBe(
      true,
    );
    expect(maySeeConcept(sharedWithProgram, { group_ids: [], member_group_ids: [114] })).toBe(
      false,
    );
  });

  it('opens every page and the drafts to a full admin in admin mode only', () => {
    const outOfAdminMode = { group_ids: [], member_group_ids: [541] };
    const inAdminMode = { group_ids: [541], member_group_ids: [541] };
    expect(isConceptAdmin(outOfAdminMode)).toBe(false);
    expect(maySeeConcept({ audience: [] }, outOfAdminMode)).toBe(false);
    expect(isConceptAdmin(inAdminMode)).toBe(true);
    expect(maySeeConcept({ audience: [] }, inAdminMode)).toBe(true);
  });
});
