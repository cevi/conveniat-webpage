/*
A login with Cevi.DB gives the admin rights for `ADMIN_RIGHTS_LIFETIME_HOURS`, the session lasts
for days. Whoever copies the session cookie of an admin gets their rights for a few hours at most,
while the app keeps working for everybody as a participant.

A request learns the groups of the person acting in two places, and both apply the expiry:

- the session callback of Auth.js, for `session.user.group_ids`, which tRPC, the route handlers,
  the server components, the preview and the proxy read;
- the auth strategy of Payload, for `req.user.groups`, which every access rule, endpoint and view
  of Payload reads, and `/api/users/me`, which answers with the same groups.

Once the login is older than the lifetime, both lack the groups that give an expiring role or a
right on single entries. Every role check then sees a participant, wherever it runs, so a new
procedure, route or rule needs nothing for it. The token and the stored user keep the groups
Cevi.DB gave: who belongs to a role, like the audience of a channel or who is alerted, is read
from the stored users and does not change.

The emergency roles do not expire, so whoever is on duty at night keeps answering the alerts. A
group is taken away whole: when a group holds an expiring role and one that does not expire, it
loses both.

A token without `signed_in_at` was issued before the time was kept and counts as expired.
*/

import { environmentVariables } from '@/config/environment-variables';
import { getGroupIdsGivenEntries } from '@/features/payload-cms/payload-cms/access-rules/access-grants';
import { getRoleGroupIds, Roles } from '@/features/payload-cms/payload-cms/access-rules/roles';
import type { CollectionAfterMeHook } from 'payload';

/** The roles that open personal data or the content of the site, and so last until a new login. */
export const EXPIRING_ROLES: readonly Roles[] = [
  Roles.FullAdmin,
  Roles.WebCoreTeam,
  Roles.TranslationTeam,
  Roles.ProgramTeam,
  Roles.BillingTeam,
  Roles.MaterialTeam,
  Roles.HelperPool,
];

/** Whether a login at `signedInAt`, in Unix seconds, no longer gives the admin rights. */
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
 * Whether the person holds rights that a new login would give back, which is when the admin
 * panel asks them to log in again.
 */
export const holdsExpiredAdminRights = (
  groupIds: readonly number[],
  signedInAt: number | undefined,
  nowSeconds: number,
): boolean =>
  withoutExpiredAdminGroupIds(groupIds, signedInAt, nowSeconds).length < groupIds.length;

/**
 * `/api/users/me` reads the stored user, whose groups the admin panel takes as the person's.
 * It answers with the groups the request acts with instead, so the panel does not show what
 * the server then refuses.
 */
export const answerMeWithActingGroups: CollectionAfterMeHook = ({ req, response }) => {
  const actingUser = req.user;
  const answer = response as { user?: { id?: unknown; groups?: unknown } } | null;
  if (!actingUser || !('groups' in actingUser) || !answer?.user) return response;
  if (answer.user.id !== actingUser.id) return response;
  return { ...answer, user: { ...answer.user, groups: actingUser.groups } };
};
