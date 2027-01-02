/*
Every right in the admin panel and in the app follows from a role, and a role is held through
membership in a Cevi.DB group. `getRoleGroupIds` is the one place a role meets its groups; nothing
else reads the group settings. On top of the settings, the full admins give groups a role, or a
level on a single collection or global, in `/admin/access-overview`, see `access-grants.ts`. A person in several groups holds the roles of all of them, and a
group may hold several roles.

- full admin: can do everything but the billing and the duties below, and alone reads the chats
  between participants; a full admin who has a duty is in its group as well
- web core team: can create collection entries, the content of the website and the app, but not the
  story, which it does not even read
- translation team: can read and update collection entries, but not create or delete
- program team: the story, and the pages it was named on (field allowsEditsByUser on some
  collections)
- billing team: the billing in the admin panel and nothing else
- material team: runs the material depot in the app (/app/material)
- Hof dashboard reviewers: review what the Höfe hand in on the Hof dashboard, without the
  admin panel
- region managers: see on the Hof dashboard where the Höfe of their region stand, and nothing
  more; the one role whose group also says what for, its region
- Einsatzzentrale: answers and closes the emergency alerts, plans the emergency piket and reads the
  NFC wristbands; is alerted about an emergency while nobody is on piket
- safety team: the Ressort Sicherheit, which writes the emergency cards and the questions of an
  alert, reads the NFC wristbands and reads the alerts without answering them
- LVZ: the Lageverfolgungszentrum, which runs the forum and its piket all year, and reads the
  alerts and the emergency piket
- Helferpool: plans the Schichteinsätze, their Schichtleitung and what each Hof owes, and exports
  the helpers who signed up for a Helfende Job or by availability
- international team: the Ressort International, which reads and answers the concept pages shared
  with it at /konzepte and nothing more; it does not open the admin panel
- logistics team: the Ressort Logistik, with the same rights as the international team on the
  concept pages shared with it

The office roles need admin mode, a fresh Cevi.DB login, for what they open in the app, and every
role of the admin panel needs it for the admin panel, see `admin-mode-groups.ts`. The duties, the
material team, the Einsatzzentrale, the Ressort Sicherheit, the LVZ and the Helferpool, work in the
app without it, and so do the roles that do not open the admin panel, like the Hof dashboard
reviewers, whatever else their group holds.

`/admin/access-overview` renders these roles against every collection and global.
*/

import { environmentVariables } from '@/config/environment-variables';
import type { RegionKey } from '@/config/regions';
import { REGION_KEYS } from '@/config/regions';
import {
  getGroupIdsGivenEntries,
  getGroupIdsGivenRole,
} from '@/features/payload-cms/payload-cms/access-rules/access-grants';
import type { Access, ClientUser, FieldAccess, PayloadRequest, TypedUser, Where } from 'payload';

/** In the order the access overview lists them. */
export enum Roles {
  FullAdmin = 'full-admin',
  WebCoreTeam = 'web-core-team',
  TranslationTeam = 'translation-team',
  ProgramTeam = 'program-team',
  BillingTeam = 'billing-team',
  MaterialTeam = 'material-team',
  HofDashboardReviewer = 'hof-dashboard-reviewer',
  RegionManager = 'region-manager',
  EmergencyCenter = 'emergency-center',
  SafetyTeam = 'safety-team',
  // the value forum topics store as their audience
  LVZ = 'forum-zentrale',
  HelperPool = 'helper-pool',
  InternationalTeam = 'international-team',
  LogisticsTeam = 'logistics-team',
}

/** The setting that names the Cevi.DB groups of a role, so the access overview can point at it. */
export const ROLE_ENVIRONMENT_VARIABLES = {
  [Roles.FullAdmin]: 'CEVIDB_GROUP_FULL_ADMIN',
  [Roles.WebCoreTeam]: 'CEVIDB_GROUP_WEB_CORE_TEAM',
  [Roles.TranslationTeam]: 'CEVIDB_GROUP_TRANSLATION_TEAM',
  [Roles.ProgramTeam]: 'CEVIDB_GROUP_PROGRAM_TEAM',
  [Roles.BillingTeam]: 'BILLING_ADMIN_GROUP_ID',
  [Roles.MaterialTeam]: 'CEVIDB_GROUP_MATERIAL_TEAM',
  [Roles.HofDashboardReviewer]: 'CEVIDB_GROUP_HOF_DASHBOARD_REVIEWERS',
  [Roles.RegionManager]: 'CEVIDB_GROUP_REGION_MANAGERS',
  [Roles.EmergencyCenter]: 'CEVIDB_GROUP_EMERGENCY_CENTER',
  [Roles.SafetyTeam]: 'CEVIDB_GROUP_SAFETY_TEAM',
  [Roles.LVZ]: 'CEVIDB_GROUP_LVZ',
  [Roles.HelperPool]: 'CEVIDB_GROUP_HELPER_POOL',
  [Roles.InternationalTeam]: 'CEVIDB_GROUP_INTERNATIONAL_TEAM',
  [Roles.LogisticsTeam]: 'CEVIDB_GROUP_LOGISTICS_TEAM',
} as const satisfies Record<Roles, keyof typeof environmentVariables>;

/**
 * The roles only the environment gives. The full admins: whoever takes over the account of one
 * must not be able to make more of them. The region managers: their setting also names the region.
 */
const FIXED_ROLES = new Set<Roles>([Roles.FullAdmin, Roles.RegionManager]);

/** The roles a full admin may give a group in the admin panel. */
export const GRANTABLE_ROLES: Roles[] = Object.values(Roles).filter(
  (role) => !FIXED_ROLES.has(role),
);

/** The Cevi.DB groups the environment names for a role. */
export const getFixedRoleGroupIds = (role: Roles): number[] =>
  role === Roles.RegionManager
    ? environmentVariables.CEVIDB_GROUP_REGION_MANAGERS.map(({ groupId }) => groupId)
    : environmentVariables[ROLE_ENVIRONMENT_VARIABLES[role]];

/** The Cevi.DB groups whose members hold a role. A role without a group has no holder. */
export const getRoleGroupIds = (role: Roles): number[] =>
  FIXED_ROLES.has(role)
    ? getFixedRoleGroupIds(role)
    : [...new Set([...getFixedRoleGroupIds(role), ...getGroupIdsGivenRole(role)])];

/**
 * Whether a stored value names a role. A document keeps what an editor once picked, so a value
 * read from one is checked before it is looked up.
 */
export const isRole = (value: unknown): value is Roles =>
  Object.values(Roles).includes(value as Roles);

/** The roles a set of Cevi.DB groups adds up to, in the order of `Roles`. */
export const getRolesOfGroups = (groupIds: readonly number[]): Roles[] =>
  Object.values(Roles).filter((role) => getRoleGroupIds(role).some((id) => groupIds.includes(id)));

/** A Cevi.DB group with rights, and the roles it holds; none if it only reaches single entries. */
export interface RoleGroup {
  groupId: number;
  roles: Roles[];
}

/** Every Cevi.DB group with rights: by the first role it holds, then those without a role. */
export const listRoleGroups = (): RoleGroup[] => {
  const groupIds = new Set([
    ...Object.values(Roles).flatMap((role) => getRoleGroupIds(role)),
    ...getGroupIdsGivenEntries(),
  ]);
  return [...groupIds].map((groupId) => ({ groupId, roles: getRolesOfGroups([groupId]) }));
};

/**
 * Reads the CeviDB groups off an authenticated user.
 *
 * The MCP plugin registers `payload-mcp-api-keys` as a second auth-enabled collection,
 * which widens Payload's `TypedUser` from `User` to `User | PayloadMcpApiKey`. An API key
 * document never acts as the user in an access rule — the MCP endpoint resolves the bearer
 * key to the `User` it is bound to and runs every operation as that user — so narrowing
 * here is safe, and beats threading the widened union through every rule below.
 */
export const getUserGroups = (
  user: ClientUser | TypedUser | null | undefined,
): { id: number }[] => {
  if (!user || !('groups' in user) || !Array.isArray(user.groups)) return [];
  return user.groups as { id: number }[];
};

/**
 * Every group of an authenticated user, those that need admin mode included: for what follows from
 * belonging to a group and not from a right of it. A user that is not logged in through the session,
 * like the owner of an MCP key, has all of them in `groups`.
 */
export const getMemberGroups = (
  user: ClientUser | TypedUser | null | undefined,
): { id: number; role_class?: string | null }[] =>
  user && 'member_groups' in user && Array.isArray(user['member_groups'])
    ? (user['member_groups'] as { id: number; role_class?: string | null }[])
    : getUserGroups(user);

/**
 * What a role needs admin mode for, see `admin-mode-groups.ts`. Every role has to say it here, or
 * the type check fails.
 *
 * - `everything`: an office role, which opens nothing without it, in the app neither
 * - `admin-panel`: a duty, which works in the app without it and opens the admin panel with it
 * - `nothing`: a role that does not open the admin panel
 */
const ADMIN_MODE_NEEDED_FOR: Record<Roles, 'everything' | 'admin-panel' | 'nothing'> = {
  [Roles.FullAdmin]: 'everything',
  [Roles.WebCoreTeam]: 'everything',
  [Roles.TranslationTeam]: 'everything',
  [Roles.ProgramTeam]: 'everything',
  [Roles.BillingTeam]: 'everything',
  [Roles.MaterialTeam]: 'admin-panel',
  [Roles.HofDashboardReviewer]: 'nothing',
  [Roles.RegionManager]: 'nothing',
  [Roles.EmergencyCenter]: 'admin-panel',
  [Roles.SafetyTeam]: 'admin-panel',
  [Roles.LVZ]: 'admin-panel',
  [Roles.HelperPool]: 'admin-panel',
  [Roles.InternationalTeam]: 'nothing',
  [Roles.LogisticsTeam]: 'nothing',
};

/** The roles whose powers in the app need admin mode, see `ADMIN_MODE_NEEDED_FOR`. */
export const OFFICE_ROLES: readonly Roles[] = Object.values(Roles).filter(
  (role) => ADMIN_MODE_NEEDED_FOR[role] === 'everything',
);

/**
 * Who may open the admin panel at all: the editors, and the teams that come for one thing, the
 * billing team for the billing, the material team for the depot setup, the Helferpool for the
 * Schichteinsätze, and the Einsatzzentrale, the LVZ and the Ressort Sicherheit for the emergency
 * alerts and what belongs to them. Opening it grants nothing by itself; every collection still
 * decides with its own rule. Follows from `ADMIN_MODE_NEEDED_FOR`.
 */
export const ADMIN_PANEL_ROLES: Roles[] = Object.values(Roles).filter(
  (role) => ADMIN_MODE_NEEDED_FOR[role] !== 'nothing',
);

/**
 * A user as the role checks read one, in both shapes: the Payload user with its `groups`, and the
 * session user with its `group_ids`. Both lack the groups that need admin mode while there is none;
 * `member_group_ids` keeps them.
 */
interface RoleHolder {
  groups?: { id: number }[];
  group_ids?: number[];
  member_group_ids?: number[] | undefined;
}

/**
 * Whether a user holds a role right now. A role that needs no admin mode counts through every group
 * of the person, so a group that also holds one that does keeps it: for the session user that is
 * every role but `OFFICE_ROLES`, for the Payload user every role but `ADMIN_PANEL_ROLES`.
 */
const holdsRole = (user: RoleHolder, role: Roles): boolean => {
  const roleGroupIds = getRoleGroupIds(role);
  const actingGroupIds = user.groups?.map((group) => group.id) ?? user.group_ids ?? [];
  if (roleGroupIds.some((id) => actingGroupIds.includes(id))) return true;
  const adminModeRoles = user.groups === undefined ? OFFICE_ROLES : ADMIN_PANEL_ROLES;
  if (adminModeRoles.includes(role)) return false;
  return roleGroupIds.some((id) => user.member_group_ids?.includes(id) === true);
};

/** Whether a user holds at least one of the roles right now, see `holdsRole`. */
export const hasAccessToThisUser = ({
  user,
  requiredRoles,
}: {
  user: RoleHolder;
  requiredRoles: Roles[];
}): boolean => requiredRoles.some((role) => holdsRole(user, role));

/**
 * Whether admin mode is all a user lacks for one of the roles: they hold it, and it does not count
 * right now. For the session user, to tell them to start it instead of refusing them.
 */
export const lacksOnlyAdminMode = ({
  user,
  requiredRoles,
}: {
  user: Pick<RoleHolder, 'group_ids' | 'member_group_ids'>;
  requiredRoles: Roles[];
}): boolean =>
  !hasAccessToThisUser({ user, requiredRoles }) &&
  hasAccessToThisUser({ user: { group_ids: user.member_group_ids ?? [] }, requiredRoles });

/** The Payload user of a request as the role checks read one. */
const toRoleHolder = (user: ClientUser | TypedUser | null | undefined): RoleHolder => ({
  groups: getUserGroups(user),
  member_group_ids: getMemberGroups(user).map((group) => group.id),
});

/** The roles the Payload user of a request holds right now, in the order of `Roles`. */
export const getActingRoles = (user: ClientUser | TypedUser | null | undefined): Roles[] =>
  Object.values(Roles).filter((role) => holdsRole(toRoleHolder(user), role));

export const hasAccessToThis: ({
  req,
  requiredRoles,
}: {
  req: PayloadRequest;
  requiredRoles: Roles[];
}) => boolean = ({ req: { user }, requiredRoles }) => {
  return hasAccessToThisUser({ user: toRoleHolder(user), requiredRoles });
};

/**
 * {@link isFullAdmin} for code that has the user but no request, like the `condition` that
 * shows an admin field.
 */
export const isFullAdminUser = (user: ClientUser | TypedUser | null | undefined): boolean =>
  hasAccessToThisUser({ user: { groups: getUserGroups(user) }, requiredRoles: [Roles.FullAdmin] });

export const isFullAdmin: ({ req }: { req: PayloadRequest }) => boolean = ({ req }) =>
  isFullAdminUser(req.user);

export const isProgramTeam: ({ req }: { req: PayloadRequest }) => boolean = ({ req }) =>
  hasAccessToThis({ req, requiredRoles: [Roles.ProgramTeam] });

/** Admin and web core team, see `hasAdminOrWebAccess`. */
const ADMIN_OR_WEB_ROLES: Roles[] = [Roles.FullAdmin, Roles.WebCoreTeam];

export const hasAdminOrWebAccess: ({ req }: { req: PayloadRequest }) => boolean = ({ req }) => {
  return hasAccessToThis({ req, requiredRoles: ADMIN_OR_WEB_ROLES });
};

/**
 * Admin, web core team and translation team: everyone who may change localized editorial
 * content. The translation team reaches a page through the same rule that lets the web team
 * write it, so the three roles share one name instead of a `requiredRoles` list per collection.
 */
export const hasEditorialAccess: ({ req }: { req: PayloadRequest }) => boolean = ({ req }) => {
  return hasAccessToThis({
    req,
    requiredRoles: [Roles.FullAdmin, Roles.WebCoreTeam, Roles.TranslationTeam],
  });
};

/**
 * The editors: everyone who works on content in the admin panel. An editor sees drafts and the
 * preview on the public site, may run the automatic translation, and reads the reference data
 * the content points at, like the Quartiere, the Funktionen and the places on the map. What an
 * editor may write is up to the rule of each collection. Being an editor opens no data about
 * people: the participant exports and the enrolments follow the rule of the collection they
 * belong to. Nor does it open the story, see `STORY_EDITOR_ROLES`. The Helferpool is not an editor:
 * it would read the Programmblöcke.
 */
export const EDITOR_ROLES: Roles[] = [
  Roles.FullAdmin,
  Roles.WebCoreTeam,
  Roles.TranslationTeam,
  Roles.ProgramTeam,
];

/**
 * Who plans the Schichteinsätze: creates, changes and deletes them, names their Schichtleitung,
 * enrols and removes helpers by hand and exports who did how many hours. They also export the
 * helpers who signed up through a helper form, from the list of Helfende Jobs. The Helferpool
 * alone, a duty like the others: a full admin who plans shifts is in its group. The web core team
 * is left out on purpose: it writes the Helfende Jobs, but does not plan who works when.
 */
export const HELPER_SHIFT_ROLES: Roles[] = [Roles.HelperPool];

/** Whether the user plans the Schichteinsätze, see `HELPER_SHIFT_ROLES`. */
export const canManageHelperShifts: ({ req }: { req: PayloadRequest }) => boolean = ({ req }) =>
  hasAccessToThis({ req, requiredRoles: HELPER_SHIFT_ROLES });

/**
 * Who reads the Helfende Jobs: whoever edits them, and the Helferpool, which exports the helpers
 * from their list. The Helferpool only reads: it neither writes the jobs nor reads the form
 * submissions, which hold every other form as well.
 */
export const canReadHelperJobs: ({ req }: { req: PayloadRequest }) => boolean = ({ req }) =>
  hasEditorialAccess({ req }) || canManageHelperShifts({ req });

/**
 * Who reads the camp's reference data, the places on the map, the camp categories and the
 * Quartiere: the editors, and the Helferpool, which picks places and categories for its
 * Schichteinsätze and sees the Quartier of each Hof.
 */
export const CAMP_REFERENCE_ROLES: Roles[] = [...EDITOR_ROLES, Roles.HelperPool];

/** Whether the user reads the camp's reference data, see `CAMP_REFERENCE_ROLES`. */
export const canReadCampReferences: ({ req }: { req: PayloadRequest }) => boolean = ({ req }) =>
  hasAccessToThis({ req, requiredRoles: CAMP_REFERENCE_ROLES });

/**
 * Who reaches the billing: the billing team alone. Full admins are left out on purpose; one who
 * also does the billing is in both groups.
 */
export const BILLING_ROLES: Roles[] = [Roles.BillingTeam];

/**
 * Who runs the material depot: the material team alone, a duty that a full admin holds only
 * through its group. Checked on the tRPC side with the session user for the app, and by the depot
 * setup in the admin panel, which is the only admin page the material team may open.
 */
export const MATERIAL_DEPOT_ROLES: Roles[] = [Roles.MaterialTeam];

/**
 * Who reviews what the Höfe hand in on the Hof dashboard and edits its settings: the full
 * admins, the web core team, and the Hof dashboard reviewers, the Ressorts Infrastruktur and
 * Programm, who get the dashboard without the web team's rights. The reviewers are not in
 * `ADMIN_PANEL_ROLES`, so the admin panel stays closed to them. Checked in Payload and, with
 * the session user, in tRPC.
 */
export const HOF_DASHBOARD_REVIEWER_ROLES: Roles[] = [
  Roles.FullAdmin,
  Roles.WebCoreTeam,
  Roles.HofDashboardReviewer,
];

/**
 * Who sees where the Höfe of a region stand: its region managers alone. The regions a user
 * manages are in `getManagedRegions`. They open no Hof's dashboard, read no answer and no file,
 * and see no other region. Checked on the tRPC side with the session user.
 */
export const REGION_MANAGER_ROLES: Roles[] = [Roles.RegionManager];

/** The regions whose group of region managers the user is in, in the order of `REGION_KEYS`. */
export const getManagedRegions = (groupIds: readonly number[]): RegionKey[] =>
  REGION_KEYS.filter((key) =>
    environmentVariables.CEVIDB_GROUP_REGION_MANAGERS.some(
      ({ region, groupId }) => region === key && groupIds.includes(groupId),
    ),
  );

/**
 * Who reads an NFC wristband in the app and sees whose it is, and keeps the list of every
 * band offline on the phone: the Ressort Sicherheit and the Einsatzzentrale, duties that a full
 * admin holds only through their groups. Checked on the tRPC side with the session user. Programming a band is not a role: the AVP of a Hof programs the
 * bands of that Hof, see `WRISTBAND_ADMIN_ROLES`.
 */
export const WRISTBAND_READER_ROLES: Roles[] = [Roles.EmergencyCenter, Roles.SafetyTeam];

/**
 * Who programs, hands out and blocks the NFC wristbands of every Hof: the full admins alone.
 * Everyone else reaches the bands of a Hof only as address administrator (AVP) of its Cevi.DB
 * group, read off the Payload user's stored roles, see `listWristbandHoefe`. The Hof dashboard
 * reviewers are left out on purpose: reviewing what a Hof hands in does not make anyone hand
 * its bands to children and read their names.
 */
export const WRISTBAND_ADMIN_ROLES: Roles[] = [Roles.FullAdmin];

/**
 * Who reads the emergency alerts without being a member of their chats: the Einsatzzentrale, the
 * LVZ and the Ressort Sicherheit. Reading leaves no trace in the chat, see
 * `EMERGENCY_HANDLER_ROLES`. Checked in tRPC and on the realtime stream with the session user.
 */
export const EMERGENCY_READER_ROLES: Roles[] = [Roles.EmergencyCenter, Roles.LVZ, Roles.SafetyTeam];

/**
 * Who handles the emergency alerts: answers, marks them as read, closes and reopens them, adds
 * people and plans the emergency piket. The Einsatzzentrale alone, so that whoever reported an
 * emergency is answered by one team, and a read mark means that it saw it. A full admin who stands
 * in for it, as when nobody is on piket, is in its group. It alone reads the mobile number a person
 * left for emergencies, with an alert of that person.
 */
export const EMERGENCY_HANDLER_ROLES: Roles[] = [Roles.EmergencyCenter];

/** What a piket is planned for: an emergency alert or the forum. */
export type PiketKind = 'EMERGENCY' | 'FORUM';

/**
 * The kinds of piket a user plans: whoever handles the alerts the emergency piket, whoever runs
 * the forum the forum piket.
 */
export const getPlannedPiketKinds = (
  user: ClientUser | TypedUser | null | undefined,
): PiketKind[] => {
  const holder = { groups: getUserGroups(user) };
  const kinds: PiketKind[] = [];
  if (hasAccessToThisUser({ user: holder, requiredRoles: EMERGENCY_HANDLER_ROLES }))
    kinds.push('EMERGENCY');
  if (hasAccessToThisUser({ user: holder, requiredRoles: FORUM_ZENTRALE_ROLES }))
    kinds.push('FORUM');
  return kinds;
};

/**
 * Who writes what the app tells people about emergencies: the emergency cards and the questions
 * an alert asks. The full admins and the Ressort Sicherheit.
 */
export const EMERGENCY_INFO_ROLES: Roles[] = [Roles.FullAdmin, Roles.SafetyTeam];

/** Whether the user writes the emergency cards and questions, see `EMERGENCY_INFO_ROLES`. */
export const canEditEmergencyInfo: ({ req }: { req: PayloadRequest }) => boolean = ({ req }) =>
  hasAccessToThis({ req, requiredRoles: EMERGENCY_INFO_ROLES });

/**
 * Whether the user may add an image or a document: the full admins and the web core team, and the
 * Ressort Sicherheit for its emergency cards. Only the first two change or delete one, because the
 * same file can stand on any page.
 */
export const canUploadMedia: ({ req }: { req: PayloadRequest }) => boolean = ({ req }) =>
  hasAdminOrWebAccess({ req }) || canEditEmergencyInfo({ req });

/**
 * Who runs the forum all year: the LVZ, a duty that a full admin holds only through its group. It
 * moderates every topic like the piket on duty, see `resolveForumModerator`, writes the topics and
 * the introduction, plans the forum piket and reads the protocol. Checked in Payload and, with the
 * session user, in tRPC.
 */
export const FORUM_ZENTRALE_ROLES: Roles[] = [Roles.LVZ];

/** Whether the user runs the forum, see `FORUM_ZENTRALE_ROLES`. */
export const canManageForum: ({ req }: { req: PayloadRequest }) => boolean = ({ req }) =>
  hasAccessToThis({ req, requiredRoles: FORUM_ZENTRALE_ROLES });

/**
 * Who sees the list of every chat, closes one or changes what it allows, and may open a private
 * one: the full admins alone. Opening takes a reason and is an entry of the audit log, see
 * `openPrivateChat`.
 */
export const CHAT_OVERSIGHT_ROLES: Roles[] = [Roles.FullAdmin];

/**
 * Who writes the story of the camp, its Ereignisse, Figuren and Challenges: the full admins and
 * the program team, which the story team is part of.
 */
export const STORY_ROLES: Roles[] = [Roles.FullAdmin, Roles.ProgramTeam];

/** Who creates and deletes story entries, see `STORY_ROLES`. */
export const canWriteStory: ({ req }: { req: PayloadRequest }) => boolean = ({ req }) =>
  hasAccessToThis({ req, requiredRoles: STORY_ROLES });

/**
 * Who reads and changes the story in the admin panel: whoever writes it, and the translation team,
 * which translates it but does not create or delete it. The web core team is left out on purpose:
 * the collections hold the whole story before it happens.
 */
export const STORY_EDITOR_ROLES: Roles[] = [...STORY_ROLES, Roles.TranslationTeam];

/** Whether the user reads and changes the story, see `STORY_EDITOR_ROLES`. */
export const canEditStory: ({ req }: { req: PayloadRequest }) => boolean = ({ req }) =>
  hasAccessToThis({ req, requiredRoles: STORY_EDITOR_ROLES });

/** Any editor, see `EDITOR_ROLES`. */
export const isEditor: ({ req }: { req: PayloadRequest }) => boolean = ({ req }) =>
  hasAccessToThis({ req, requiredRoles: EDITOR_ROLES });

/**
 * Who has a text translated or proofread while editing: the editors, and the Ressort Sicherheit
 * for its emergency cards. Both work with the caller's own rights on the document.
 */
export const canUseWritingAids: ({ req }: { req: PayloadRequest }) => boolean = ({ req }) =>
  isEditor({ req }) || canEditEmergencyInfo({ req });

/**
 * The Cevi.DB groups that open the admin panel: those with one of `ADMIN_PANEL_ROLES`, and those
 * a full admin gave a single collection or global.
 */
export const getAdminPanelGroupIds = (): number[] => [
  ...new Set([
    ...ADMIN_PANEL_ROLES.flatMap((role) => getRoleGroupIds(role)),
    ...getGroupIdsGivenEntries(),
  ]),
];

/** Whether the user may open the admin panel, see `getAdminPanelGroupIds`. */
export const canOpenAdminPanel: ({ req }: { req: PayloadRequest }) => boolean = ({ req }) => {
  const groupIds = getAdminPanelGroupIds();
  return getUserGroups(req.user).some((group) => groupIds.includes(group.id));
};

/** The billing team, and the billing's own code, which marks its requests as internal. */
export const canAccessBilling: Access = ({ req }) => {
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
  if (req.context?.['internal'] === true) return true;
  return hasAccessToThis({ req, requiredRoles: BILLING_ROLES });
};

/** `canAccessBilling` for a single field. */
export const canAccessBillingField: FieldAccess = ({ req }) => {
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
  if (req.context?.['internal'] === true) return true;
  return hasAccessToThis({ req, requiredRoles: BILLING_ROLES });
};

/**
 * Who reads the outgoing mails: the full admins all of them, the billing team the mails sent
 * for a registration, the bills and the reminders about missing details, which the E-Mails
 * tab of a registration lists. Form submission mails stay with the admins: they carry what
 * someone typed into a form.
 *
 * The mail's `type` is derived on read and cannot be queried, so the rule asks for the stored
 * links instead, and turns away anything linked to a form submission as well.
 */
export const canReadOutgoingEmail = ({ req }: { req: PayloadRequest }): boolean | Where => {
  if (isFullAdmin({ req })) return true;
  if (!hasAccessToThis({ req, requiredRoles: BILLING_ROLES })) return false;
  return {
    and: [
      { formSubmission: { exists: false } },
      { or: [{ billParticipant: { exists: true } }, { billParticipants: { exists: true } }] },
    ],
  };
};

/**
 * The billing team, the full admins and the web core team.
 *
 * For shared reference data the billing sync owns but other areas look up, like the Höfe:
 * billing maintains it, admin and web have to see it to build on it.
 */
export const hasBillingOrAdminOrWebAccess: Access = (args) => {
  if (hasAdminOrWebAccess({ req: args.req })) return true;
  return canAccessBilling(args);
};

/**
 * Who reads the list of Höfe: whoever maintains it, the billing, admin and web, and the
 * Helferpool, which sets what each Hof takes on and looks a Hof up. The Helferpool only reads:
 * the sync writes the Höfe, and the AVP addresses stay narrowed to the billing on the field.
 */
export const canReadHoefe: Access = (args) => {
  if (canManageHelperShifts({ req: args.req })) return true;
  return hasBillingOrAdminOrWebAccess(args);
};

/** Who sees next to the name of a user which functions they hold. */
export const USER_FUNKTIONEN_ROLES: Roles[] = [...EDITOR_ROLES, Roles.HelperPool];

/**
 * Who reads the name of every user: the editors, who see in the admin panel who wrote and last
 * edited what, the Helferpool, which picks the Schichtleitung and enrols helpers by hand, and the
 * Einsatzzentrale, the LVZ and the Ressort Sicherheit, who put people on piket and see who edited
 * what. Everything beyond the name has a rule of its own on the field, see `userFieldAccess`.
 */
export const USER_NAME_ROLES: Roles[] = [
  ...USER_FUNKTIONEN_ROLES,
  Roles.EmergencyCenter,
  Roles.LVZ,
  Roles.SafetyTeam,
];

/**
 * Who reads a user: `USER_NAME_ROLES` everyone, every other person their own user document and
 * nobody else's.
 *
 * Payload's account page in the admin panel and `/api/users/me` both load the signed-in
 * person's own document. Without the second half the billing and material teams, who may open
 * the admin panel but not read users, got «not found» on the account page and a 403 from
 * `/api/users/me`.
 */
export const canReadUser = ({ req }: { req: PayloadRequest }): boolean | Where => {
  if (hasAccessToThis({ req, requiredRoles: USER_NAME_ROLES })) return true;
  const userId = req.user?.id;
  if (userId === undefined) return false;
  return { id: { equals: userId } };
};

/**
 * The read rule of a user field that is not the name: the full admins, the given roles, and each
 * person on their own user document. Payload asks without an id when a list is filtered or sorted
 * by the field, so nobody else finds out by a search what the field hides from them.
 */
export const userFieldAccess =
  (...roles: Roles[]): FieldAccess =>
  ({ req, id }) => {
    if (id !== undefined && id === req.user?.id) return true;
    return hasAccessToThis({ req, requiredRoles: [Roles.FullAdmin, ...roles] });
  };

export const hasAccessToThisHelper = ({
  requiredRoles,
}: {
  requiredRoles: Roles[];
}): (({ req }: { req: PayloadRequest }) => boolean) => {
  return ({ req }: { req: PayloadRequest }) => hasAccessToThis({ req, requiredRoles });
};

export const ProgramTeamAccessForGenericPage = ({
  req,
}: {
  req: PayloadRequest;
}): boolean | Where => {
  // program team has access if the user is in the program team group and the page allows edits by user

  // if user is higher privileged, grant access
  if (hasEditorialAccess({ req })) return true;

  if (!isProgramTeam({ req })) return false;

  // return the query to filter if the user is in the allowsEditsByUser field of the page
  const query: Where = {
    allowsEditsByUser: {
      contains: req.user?.id,
    },
  };

  return query;
};

/** Keeps an entry out of the sidebar of everyone who holds none of the roles. */
export const hiddenUnlessRole =
  (requiredRoles: Roles[]) =>
  ({ user }: { user: ClientUser | TypedUser | null }): boolean =>
    !user || !hasAccessToThisUser({ user: { groups: getUserGroups(user) }, requiredRoles });

export const shouldHideInAdminPanel = hiddenUnlessRole(ADMIN_OR_WEB_ROLES);

/** Keeps the Schichteinsätze out of the sidebar of everyone who may not plan them. */
export const shouldHideHelperShifts = hiddenUnlessRole(HELPER_SHIFT_ROLES);

/** Keeps the story out of the sidebar of everyone who may not read it. */
export const shouldHideStory = hiddenUnlessRole(STORY_EDITOR_ROLES);

export const shouldHideInAdminPanelIfNotAdmin = hiddenUnlessRole([Roles.FullAdmin]);
