import { listRoleGroups } from '@/features/payload-cms/payload-cms/access-rules/roles';
import type { AccessGroupSizes } from '@/features/payload-cms/payload-cms/utils/access-group-sizes';
import type { User } from '@/features/payload-cms/payload-types';
import type { GroupRole } from '@/lib/hitobito/services/group.service';
import type { Payload } from 'payload';

type UserGroup = NonNullable<User['groups']>[number];

/** What the sync needs from Cevi.DB. */
export interface AccessGroupSource {
  getGroupName: (groupId: string) => Promise<string>;
  /** Every role in the group, or `undefined` when Cevi.DB does not show all of them. */
  listRoles: (groupId: string) => Promise<GroupRole[] | undefined>;
}

export interface AccessGroupSyncResult {
  /** Groups whose members were read. */
  read: number;
  /** Groups Cevi.DB does not show in full; their members stay as the last login stored them. */
  notReadable: number[];
  /** Groups that could not be read this time; their members stay as they were. */
  failed: number[];
  usersWritten: number;
  usersFailed: number;
  /** How many people are in each group that was read, with or without a user here. */
  groupSizes: AccessGroupSizes;
}

const toKey = (group: UserGroup): string =>
  JSON.stringify([group.id, group.name, group.role_name, group.role_class]);

const isSameMembership = (a: UserGroup[], b: UserGroup[]): boolean => {
  const keys = new Set(b.map((group) => toKey(group)));
  return a.length === b.length && a.every((group) => keys.has(toKey(group)));
};

/**
 * Brings the stored groups of the website's users in line with who is in the Cevi.DB groups with
 * rights, so somebody removed there loses the rights here without having to log in again.
 *
 * Only what Cevi.DB answered in full changes anything: a group it refuses or fails to answer
 * leaves its members as they were. Creates no users; whoever never logged in has none.
 */
export const syncAccessGroupMembers = async (
  payload: Payload,
  source: AccessGroupSource,
): Promise<AccessGroupSyncResult> => {
  const notReadable: number[] = [];
  const failed: number[] = [];
  const readGroupIds = new Set<number>();
  const groupSizes: AccessGroupSizes = {};
  const groupsByPerson = new Map<number, UserGroup[]>();
  let lastError: unknown;

  for (const { groupId } of listRoleGroups()) {
    try {
      const roles = await source.listRoles(String(groupId));
      if (roles === undefined) {
        notReadable.push(groupId);
        continue;
      }
      const name = await source.getGroupName(String(groupId));
      readGroupIds.add(groupId);
      groupSizes[groupId] = new Set(roles.map(({ personId }) => personId)).size;
      for (const { personId, roleName, roleClass } of roles) {
        groupsByPerson.set(personId, [
          ...(groupsByPerson.get(personId) ?? []),
          { id: groupId, name, role_name: roleName, role_class: roleClass },
        ]);
      }
    } catch (error: unknown) {
      lastError = error;
      failed.push(groupId);
      payload.logger.warn(
        { err: error, 'cevidb.group_id': groupId },
        'Could not read the members of a Cevi.DB group with rights; they stay as they were',
      );
    }
  }

  const result = { read: readGroupIds.size, notReadable, failed, groupSizes };
  if (readGroupIds.size === 0) {
    if (failed.length > 0) {
      throw new Error('No Cevi.DB group with rights could be read', { cause: lastError });
    }
    return { ...result, usersWritten: 0, usersFailed: 0 };
  }

  const { docs: users } = await payload.find({
    collection: 'users',
    where: {
      or: [
        { cevi_db_uuid: { in: [...groupsByPerson.keys()] } },
        { 'groups.id': { in: [...readGroupIds] } },
      ],
    },
    depth: 0,
    pagination: false,
    select: { cevi_db_uuid: true, groups: true },
  });

  // Every group with rights being empty at once is far likelier an answer gone wrong than a camp
  // without a single admin.
  if (groupsByPerson.size === 0 && users.length > 0) {
    throw new Error(
      'Cevi.DB shows no member in any group with rights; refusing to remove them all',
    );
  }

  let usersWritten = 0;
  let usersFailed = 0;
  for (const user of users) {
    if (typeof user.cevi_db_uuid !== 'number') continue;
    const current = user.groups ?? [];
    const next = [
      ...current.filter((group) => !readGroupIds.has(group.id)),
      ...(groupsByPerson.get(user.cevi_db_uuid) ?? []),
    ];
    if (isSameMembership(current, next)) continue;
    try {
      await payload.update({ collection: 'users', id: user.id, data: { groups: next } });
      usersWritten += 1;
      // the groups also decide the announcement chats, like at a login
      await payload.jobs.queue({
        task: 'syncNewUserAnnouncementChats',
        input: { userId: user.id },
      });
    } catch (error: unknown) {
      // one broken user must not keep the next one's removed rights alive
      usersFailed += 1;
      payload.logger.error(
        { err: error, 'user.id': user.id },
        'Could not store the Cevi.DB groups of a user',
      );
    }
  }
  return { ...result, usersWritten, usersFailed };
};
