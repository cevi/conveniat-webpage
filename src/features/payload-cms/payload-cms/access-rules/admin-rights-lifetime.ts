/*
A login with Cevi.DB gives the rights of the admin panel for `ADMIN_RIGHTS_LIFETIME_HOURS`, the
session lasts for days. Whoever copies the session cookie of an admin so gets their rights for a
few hours at most, while the app keeps running for everybody.

After that time the user Payload works with for a request, `req.user`, holds none of the groups
that give an expiring role or a right on single entries, and the stored user keeps them. Every
rule of Payload then sees a participant: the admin panel, the REST API, the exports and the
custom endpoints. The tRPC procedures of the admin panel, `trpcAdminProcedure` and
`trpcFullAdminProcedure`, see the same. The app keeps its rights for the whole session: its
procedures check the roles of the session.

The emergency roles do not expire, so whoever is on duty at night keeps answering the alerts in
the admin panel. A group is taken away whole: when a group holds an expiring role and one that
does not expire, it loses both.

A token without `signed_in_at` was issued before the time was kept and counts as expired.
*/

import { environmentVariables } from '@/config/environment-variables';
import { getGroupIdsGivenEntries } from '@/features/payload-cms/payload-cms/access-rules/access-grants';
import { getRoleGroupIds, Roles } from '@/features/payload-cms/payload-cms/access-rules/roles';

/** The roles that open personal data in the admin panel, and so last until a new login. */
export const EXPIRING_ROLES: readonly Roles[] = [
  Roles.FullAdmin,
  Roles.WebCoreTeam,
  Roles.TranslationTeam,
  Roles.ProgramTeam,
  Roles.BillingTeam,
  Roles.MaterialTeam,
  Roles.HelperPool,
];

/** Whether a login at `signedInAt`, in Unix seconds, no longer gives the rights of the panel. */
export const haveAdminRightsExpired = (
  signedInAt: number | undefined,
  nowSeconds: number,
): boolean =>
  signedInAt === undefined ||
  nowSeconds - signedInAt >= environmentVariables.ADMIN_RIGHTS_LIFETIME_HOURS * 60 * 60;

/** The Cevi.DB groups whose rights end with the lifetime of a login. */
const getExpiringGroupIds = (): Set<number> =>
  new Set([
    ...EXPIRING_ROLES.flatMap((role) => getRoleGroupIds(role)),
    ...getGroupIdsGivenEntries(),
  ]);

/**
 * The group ids a request may act with: all of them while the login is recent, else those
 * without an expiring right.
 */
export const withoutExpiredAdminGroupIds = (
  groupIds: readonly number[],
  signedInAt: number | undefined,
  nowSeconds: number,
): number[] => {
  if (!haveAdminRightsExpired(signedInAt, nowSeconds)) return [...groupIds];
  const expiring = getExpiringGroupIds();
  return groupIds.filter((id) => !expiring.has(id));
};

/** {@link withoutExpiredAdminGroupIds} for the groups of a Payload user. */
export const withoutExpiredAdminGroups = <Group extends { id: number }>(
  groups: readonly Group[],
  signedInAt: number | undefined,
  nowSeconds: number,
): Group[] => {
  if (!haveAdminRightsExpired(signedInAt, nowSeconds)) return [...groups];
  const expiring = getExpiringGroupIds();
  return groups.filter((group) => !expiring.has(group.id));
};

/**
 * A session user as the admin panel sees it: without the groups whose rights expired. For the
 * tRPC procedures that serve the admin panel.
 */
export const withAdminPanelRights = <
  User extends { group_ids: number[]; signed_in_at?: number | undefined },
>(
  user: User,
  nowSeconds: number,
): User => ({
  ...user,
  group_ids: withoutExpiredAdminGroupIds(user.group_ids, user.signed_in_at, nowSeconds),
});

/**
 * Whether the person holds rights in the admin panel that a new login would give back, which is
 * when the panel asks them to log in again.
 */
export const holdsExpiredAdminRights = (
  groupIds: readonly number[],
  signedInAt: number | undefined,
  nowSeconds: number,
): boolean =>
  withoutExpiredAdminGroupIds(groupIds, signedInAt, nowSeconds).length < groupIds.length;
