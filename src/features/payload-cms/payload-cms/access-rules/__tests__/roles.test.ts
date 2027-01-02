jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    CEVIDB_GROUP_FULL_ADMIN: [541],
    CEVIDB_GROUP_WEB_CORE_TEAM: [105],
    CEVIDB_GROUP_TRANSLATION_TEAM: [106],
    // one group holding two roles, the way a deployment may configure it
    CEVIDB_GROUP_PROGRAM_TEAM: [107, 541],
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
  canAccessBilling,
  canEditEmergencyInfo,
  canManageForum,
  canManageHelperShifts,
  canOpenAdminPanel,
  canReadCampReferences,
  canReadHelperJobs,
  canReadHoefe,
  canReadOutgoingEmail,
  canReadUser,
  canUploadMedia,
  canUseWritingAids,
  EMERGENCY_HANDLER_ROLES,
  EMERGENCY_READER_ROLES,
  getRolesOfGroups,
  hasAccessToThisHelper,
  hasAdminOrWebAccess,
  hasBillingOrAdminOrWebAccess,
  hasEditorialAccess,
  isEditor,
  isFullAdmin,
  isRole,
  listRoleGroups,
  ProgramTeamAccessForGenericPage,
  Roles,
  WRISTBAND_READER_ROLES,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import type { PayloadRequest } from 'payload';

const FULL_ADMIN = 541;
const WEB_CORE_TEAM = 105;
const TRANSLATION_TEAM = 106;
const PROGRAM_TEAM = 107;
const BILLING = 900;
const MATERIAL_TEAM = 108;
const HOF_DASHBOARD_REVIEWER = 109;
const SAFETY_TEAM = 110;
const LVZ = 111;
const HELPER_POOL = 112;
const EMERGENCY_CENTER = 113;
const INTERNATIONAL_TEAM = 114;
const LOGISTICS_TEAM = 115;
/** A camp participant: logged in through Cevi.DB, in no group that reaches the admin panel. */
const PARTICIPANT = 4242;

const requestFor = (...groupIds: number[]): PayloadRequest =>
  ({ user: { id: 'u1', groups: groupIds.map((id) => ({ id })) } }) as unknown as PayloadRequest;

const anonymous = { user: undefined } as unknown as PayloadRequest;

describe('the named access rules', () => {
  const cases = [
    { name: 'isFullAdmin', rule: isFullAdmin, granted: [FULL_ADMIN] },
    {
      name: 'hasAdminOrWebAccess',
      rule: hasAdminOrWebAccess,
      granted: [FULL_ADMIN, WEB_CORE_TEAM],
    },
    {
      name: 'hasEditorialAccess',
      rule: hasEditorialAccess,
      granted: [FULL_ADMIN, WEB_CORE_TEAM, TRANSLATION_TEAM],
    },
  ];

  it.each(cases)('$name grants exactly its own groups', ({ rule, granted }) => {
    for (const groupId of [FULL_ADMIN, WEB_CORE_TEAM, TRANSLATION_TEAM, PROGRAM_TEAM]) {
      expect(rule({ req: requestFor(groupId) })).toBe(granted.includes(groupId));
    }
  });

  it.each(cases)('$name denies a camp participant and an anonymous request', ({ rule }) => {
    expect(rule({ req: requestFor(PARTICIPANT) })).toBe(false);
    expect(rule({ req: anonymous })).toBe(false);
  });

  it('grants a person the rights of every group they are in', () => {
    expect(hasEditorialAccess({ req: requestFor(PARTICIPANT, TRANSLATION_TEAM) })).toBe(true);
  });
});

describe('the roles of a Cevi.DB group', () => {
  it('lists every group that holds a role once, with all the roles it holds', () => {
    expect(listRoleGroups()).toEqual([
      { groupId: FULL_ADMIN, roles: [Roles.FullAdmin, Roles.ProgramTeam] },
      { groupId: WEB_CORE_TEAM, roles: [Roles.WebCoreTeam] },
      { groupId: TRANSLATION_TEAM, roles: [Roles.TranslationTeam] },
      { groupId: PROGRAM_TEAM, roles: [Roles.ProgramTeam] },
      { groupId: BILLING, roles: [Roles.BillingTeam] },
      { groupId: MATERIAL_TEAM, roles: [Roles.MaterialTeam] },
      { groupId: HOF_DASHBOARD_REVIEWER, roles: [Roles.HofDashboardReviewer] },
      { groupId: EMERGENCY_CENTER, roles: [Roles.EmergencyCenter] },
      { groupId: SAFETY_TEAM, roles: [Roles.SafetyTeam] },
      { groupId: LVZ, roles: [Roles.LVZ] },
      { groupId: HELPER_POOL, roles: [Roles.HelperPool] },
      { groupId: INTERNATIONAL_TEAM, roles: [Roles.InternationalTeam] },
      { groupId: LOGISTICS_TEAM, roles: [Roles.LogisticsTeam] },
    ]);
  });

  it('adds up the roles of several groups and ignores a group without a role', () => {
    expect(getRolesOfGroups([PARTICIPANT, BILLING, TRANSLATION_TEAM])).toEqual([
      Roles.TranslationTeam,
      Roles.BillingTeam,
    ]);
    expect(getRolesOfGroups([PARTICIPANT])).toEqual([]);
  });
});

describe('isRole', () => {
  it('tells a role from a value a document may still carry', () => {
    expect(isRole('translation-team')).toBe(true);
    expect(isRole('a-role-that-was-renamed')).toBe(false);
    expect(isRole(42)).toBe(false);
  });
});

describe('opening the admin panel', () => {
  it('is open to the editors and to every team that comes for one thing', () => {
    for (const groupId of [
      FULL_ADMIN,
      WEB_CORE_TEAM,
      TRANSLATION_TEAM,
      PROGRAM_TEAM,
      BILLING,
      MATERIAL_TEAM,
      EMERGENCY_CENTER,
      LVZ,
      SAFETY_TEAM,
    ]) {
      expect(canOpenAdminPanel({ req: requestFor(groupId) })).toBe(true);
    }
  });

  it('stays closed to the Hof dashboard reviewers, the Ressort International, participants and anonymous requests', () => {
    expect(canOpenAdminPanel({ req: requestFor(INTERNATIONAL_TEAM) })).toBe(false);
    expect(canOpenAdminPanel({ req: requestFor(LOGISTICS_TEAM) })).toBe(false);
    expect(canOpenAdminPanel({ req: requestFor(HOF_DASHBOARD_REVIEWER) })).toBe(false);
    expect(canOpenAdminPanel({ req: requestFor(PARTICIPANT) })).toBe(false);
    expect(canOpenAdminPanel({ req: anonymous })).toBe(false);
  });
});

describe('isEditor', () => {
  it('covers the content roles and neither of the single-purpose teams', () => {
    for (const groupId of [FULL_ADMIN, WEB_CORE_TEAM, TRANSLATION_TEAM, PROGRAM_TEAM]) {
      expect(isEditor({ req: requestFor(groupId) })).toBe(true);
    }
    for (const groupId of [
      BILLING,
      MATERIAL_TEAM,
      HOF_DASHBOARD_REVIEWER,
      HELPER_POOL,
      EMERGENCY_CENTER,
      LVZ,
      SAFETY_TEAM,
      INTERNATIONAL_TEAM,
      LOGISTICS_TEAM,
      PARTICIPANT,
    ]) {
      expect(isEditor({ req: requestFor(groupId) })).toBe(false);
    }
  });
});

describe('canAccessBilling', () => {
  it('is granted by the billing group alone', () => {
    expect(canAccessBilling({ req: requestFor(BILLING) })).toBe(true);
    expect(canAccessBilling({ req: requestFor(PARTICIPANT, BILLING) })).toBe(true);
  });

  it('is not part of being a full admin', () => {
    expect(canAccessBilling({ req: requestFor(FULL_ADMIN) })).toBe(false);
    expect(canAccessBilling({ req: requestFor(FULL_ADMIN, BILLING) })).toBe(true);
  });

  it('lets the billing code through on a request it marked as internal', () => {
    const internal = { ...anonymous, context: { internal: true } } as unknown as PayloadRequest;
    expect(canAccessBilling({ req: internal })).toBe(true);
  });
});

describe('canReadOutgoingEmail', () => {
  it('lets the full admins read every mail', () => {
    expect(canReadOutgoingEmail({ req: requestFor(FULL_ADMIN) })).toBe(true);
  });

  it('narrows the billing team to the mails of its registrations', () => {
    expect(canReadOutgoingEmail({ req: requestFor(BILLING) })).toEqual({
      and: [
        { formSubmission: { exists: false } },
        { or: [{ billParticipant: { exists: true } }, { billParticipants: { exists: true } }] },
      ],
    });
  });

  it('stops everyone else, the web core team included', () => {
    for (const group of [
      WEB_CORE_TEAM,
      TRANSLATION_TEAM,
      PROGRAM_TEAM,
      MATERIAL_TEAM,
      PARTICIPANT,
    ]) {
      expect(canReadOutgoingEmail({ req: requestFor(group) })).toBe(false);
    }
    expect(canReadOutgoingEmail({ req: anonymous })).toBe(false);
  });
});

describe('hasBillingOrAdminOrWebAccess', () => {
  it('lets the billing team, the admins and the web core team in, and nobody else', () => {
    expect(hasBillingOrAdminOrWebAccess({ req: requestFor(BILLING) })).toBe(true);
    expect(hasBillingOrAdminOrWebAccess({ req: requestFor(FULL_ADMIN) })).toBe(true);
    expect(hasBillingOrAdminOrWebAccess({ req: requestFor(WEB_CORE_TEAM) })).toBe(true);
    expect(hasBillingOrAdminOrWebAccess({ req: requestFor(TRANSLATION_TEAM) })).toBe(false);
    expect(hasBillingOrAdminOrWebAccess({ req: requestFor(PROGRAM_TEAM) })).toBe(false);
    expect(hasBillingOrAdminOrWebAccess({ req: requestFor(PARTICIPANT) })).toBe(false);
    expect(hasBillingOrAdminOrWebAccess({ req: anonymous })).toBe(false);
  });
});

const readsHoefe = (groupId: number): unknown =>
  canReadHoefe({ req: requestFor(groupId) } as never);

describe('canReadUser', () => {
  it('lets the editors and the Helferpool read every user', () => {
    for (const group of [FULL_ADMIN, WEB_CORE_TEAM, TRANSLATION_TEAM, PROGRAM_TEAM, HELPER_POOL]) {
      expect(canReadUser({ req: requestFor(group) })).toBe(true);
    }
  });

  it('narrows everyone else to their own user document', () => {
    for (const group of [BILLING, MATERIAL_TEAM, PARTICIPANT]) {
      expect(canReadUser({ req: requestFor(group) })).toEqual({ id: { equals: 'u1' } });
    }
  });

  it('stops an anonymous request', () => {
    expect(canReadUser({ req: anonymous })).toBe(false);
  });
});

describe('canReadHelperJobs', () => {
  it('lets the Helferpool read the Helfende Jobs next to those who edit them', () => {
    for (const groupId of [FULL_ADMIN, WEB_CORE_TEAM, TRANSLATION_TEAM, HELPER_POOL]) {
      expect(canReadHelperJobs({ req: requestFor(groupId) })).toBe(true);
    }
    for (const groupId of [PROGRAM_TEAM, BILLING, PARTICIPANT]) {
      expect(canReadHelperJobs({ req: requestFor(groupId) })).toBe(false);
    }
    expect(canReadHelperJobs({ req: anonymous })).toBe(false);
  });
});

describe('canManageHelperShifts', () => {
  it('lets the Helferpool alone plan the Schichteinsätze, a duty even a full admin has by its group', () => {
    expect(canManageHelperShifts({ req: requestFor(HELPER_POOL) })).toBe(true);
    for (const groupId of [
      FULL_ADMIN,
      WEB_CORE_TEAM,
      TRANSLATION_TEAM,
      PROGRAM_TEAM,
      BILLING,
      PARTICIPANT,
    ]) {
      expect(canManageHelperShifts({ req: requestFor(groupId) })).toBe(false);
    }
    expect(canManageHelperShifts({ req: anonymous })).toBe(false);
  });

  it('gives the Helferpool none of the other rights of the web team', () => {
    expect(hasAdminOrWebAccess({ req: requestFor(HELPER_POOL) })).toBe(false);
    expect(hasEditorialAccess({ req: requestFor(HELPER_POOL) })).toBe(false);
  });

  it('lets the Helferpool into the admin panel without making it an editor, who writes the story', () => {
    expect(canOpenAdminPanel({ req: requestFor(HELPER_POOL) })).toBe(true);
    expect(isEditor({ req: requestFor(HELPER_POOL) })).toBe(false);
  });

  it('lets the Helferpool read the list of Höfe, which billing, admin and web maintain', () => {
    for (const groupId of [HELPER_POOL, BILLING, FULL_ADMIN, WEB_CORE_TEAM]) {
      expect(readsHoefe(groupId)).toBe(true);
    }
    for (const groupId of [PROGRAM_TEAM, TRANSLATION_TEAM, MATERIAL_TEAM, PARTICIPANT]) {
      expect(readsHoefe(groupId)).toBe(false);
    }
  });

  it('lets the Helferpool read the places and categories its Schichteinsätze point at', () => {
    for (const groupId of [HELPER_POOL, PROGRAM_TEAM, TRANSLATION_TEAM]) {
      expect(canReadCampReferences({ req: requestFor(groupId) })).toBe(true);
    }
    for (const groupId of [BILLING, MATERIAL_TEAM, PARTICIPANT]) {
      expect(canReadCampReferences({ req: requestFor(groupId) })).toBe(false);
    }
  });
});

/** The groups a rule lets through. */
const holders = (rule: (args: { req: PayloadRequest }) => boolean): number[] =>
  [
    FULL_ADMIN,
    WEB_CORE_TEAM,
    TRANSLATION_TEAM,
    SAFETY_TEAM,
    LVZ,
    EMERGENCY_CENTER,
    PARTICIPANT,
  ].filter((groupId) => rule({ req: requestFor(groupId) }));

const holdersOf = (requiredRoles: Roles[]): number[] =>
  holders(hasAccessToThisHelper({ requiredRoles }));

describe('who does what in an emergency and in the forum', () => {
  it('lets three duty teams read the alerts, and the Einsatzzentrale alone handle one', () => {
    expect(holdersOf(EMERGENCY_READER_ROLES)).toEqual([SAFETY_TEAM, LVZ, EMERGENCY_CENTER]);
    expect(holdersOf(EMERGENCY_HANDLER_ROLES)).toEqual([EMERGENCY_CENTER]);
  });

  it('lets the Ressort Sicherheit add files for its cards, and change none', () => {
    expect(holders(canUploadMedia)).toEqual([FULL_ADMIN, WEB_CORE_TEAM, SAFETY_TEAM]);
    expect(holders(hasAdminOrWebAccess)).toEqual([FULL_ADMIN, WEB_CORE_TEAM]);
  });

  it('lets the Ressort Sicherheit write the emergency cards, and have them translated', () => {
    expect(holders(canEditEmergencyInfo)).toEqual([FULL_ADMIN, SAFETY_TEAM]);
    expect(holders(canUseWritingAids)).toEqual([
      FULL_ADMIN,
      WEB_CORE_TEAM,
      TRANSLATION_TEAM,
      SAFETY_TEAM,
    ]);
  });

  it('leaves the forum to the LVZ and the wristbands to the other two', () => {
    expect(holders(canManageForum)).toEqual([LVZ]);
    expect(holdersOf(WRISTBAND_READER_ROLES)).toEqual([SAFETY_TEAM, EMERGENCY_CENTER]);
  });
});

describe('ProgramTeamAccessForGenericPage', () => {
  it('narrows the program team to the pages it was named on', () => {
    expect(ProgramTeamAccessForGenericPage({ req: requestFor(PROGRAM_TEAM) })).toEqual({
      allowsEditsByUser: { contains: 'u1' },
    });
  });

  it('lets the editorial roles through unnarrowed and stops everyone else', () => {
    expect(ProgramTeamAccessForGenericPage({ req: requestFor(TRANSLATION_TEAM) })).toBe(true);
    expect(ProgramTeamAccessForGenericPage({ req: requestFor(PARTICIPANT) })).toBe(false);
  });
});
