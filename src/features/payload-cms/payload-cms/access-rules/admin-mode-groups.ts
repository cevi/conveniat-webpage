/*
What admin mode opens. A request learns the groups of the person acting in two places, and both
leave out the groups that need admin mode while the request has none:

- the session callback of Auth.js, for `session.user.group_ids`, which tRPC, the route handlers,
  the server components and the proxy read. It leaves out the groups of `OFFICE_ROLES` and those
  given single entries: previews, drafts, chat oversight, exports and the rest of the office work
  in the app need admin mode. The duties, like the Einsatzzentrale, Sicherheit, the LVZ, the
  material team and the Helferpool, come from groups of their own and work without it.
- the auth strategy of Payload, for `req.user.groups`, which every access rule, endpoint and view
  of Payload reads. It leaves out every group that opens the admin panel, see
  `getAdminPanelGroupIds`, so the admin panel and Payload's REST and GraphQL API need admin mode
  for every role. `/api/users/me` answers with the same groups.

A new procedure, route or rule needs nothing for it, and a case nobody thought of fails closed. A
group is taken away whole, with the single entries given to it. Its roles that need no admin mode
stay: the role checks in `roles.ts` read those from every group of the person, which the session user
carries as `member_group_ids` and the Payload user as `member_groups`. Which role needs admin mode for
what is `ADMIN_MODE_NEEDED_FOR` there. So
Infrastruktur, whose group also edits the camp map, opens the Hof dashboard and the material depot
without admin mode, and the map with it.

Who belongs to a group is another question: `session.user.member_group_ids` keeps every group, for
the pages restricted to groups, the audiences of the concept pages and the Höfe, and
`req.user.member_groups` for the AVP of a Hof. Who belongs to a
role, like the audience of a channel or who is alerted, is read from the stored users, which keep
their groups.
*/

import { getGroupIdsGivenEntries } from '@/features/payload-cms/payload-cms/access-rules/access-grants';
import {
  getAdminPanelGroupIds,
  getRoleGroupIds,
  OFFICE_ROLES,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import type { CollectionAfterMeHook } from 'payload';

const getOfficeGroupIds = (): Set<number> =>
  new Set([...OFFICE_ROLES.flatMap((role) => getRoleGroupIds(role)), ...getGroupIdsGivenEntries()]);

/** The groups a session acts with in the app: all of them in admin mode, else no office group. */
export const getActingGroupIds = (groupIds: readonly number[], isAdminMode: boolean): number[] => {
  if (isAdminMode) return [...groupIds];
  const office = getOfficeGroupIds();
  return groupIds.filter((id) => !office.has(id));
};

/** The groups a Payload user acts with: all of them in admin mode, else none of the admin panel. */
export const getActingPayloadGroups = <Group extends { id: number }>(
  groups: readonly Group[],
  isAdminMode: boolean,
): Group[] => {
  if (isAdminMode) return [...groups];
  const adminPanel = new Set(getAdminPanelGroupIds());
  return groups.filter((group) => !adminPanel.has(group.id));
};

/** Whether somebody holds a role that admin mode is for; without one it has nothing to open. */
export const holdsAdminModeRole = (groupIds: readonly number[]): boolean => {
  const adminPanel = new Set([...getAdminPanelGroupIds(), ...getOfficeGroupIds()]);
  return groupIds.some((id) => adminPanel.has(id));
};

/**
 * `/api/users/me` reads the stored user, whose groups the admin panel takes as the person's.
 * It answers with the groups the request acts with, so the panel does not offer what the server
 * then refuses.
 */
export const answerMeWithActingGroups: CollectionAfterMeHook = ({ req, response }) => {
  const actingUser = req.user;
  const answer = response as { user?: { id?: unknown; groups?: unknown } } | null;
  if (!actingUser || !('groups' in actingUser) || !answer?.user) return response;
  if (answer.user.id !== actingUser.id) return response;
  return { ...answer, user: { ...answer.user, groups: actingUser.groups } };
};
