jest.mock('@/features/payload-cms/payload-cms/access-rules/roles', () => ({
  listRoleGroups: (): { groupId: number }[] => [{ groupId: 10 }, { groupId: 20 }],
}));

import type { AccessGroupSource } from '@/features/payload-cms/payload-cms/utils/sync-access-group-members';
import { syncAccessGroupMembers } from '@/features/payload-cms/payload-cms/utils/sync-access-group-members';
import type { GroupRole } from '@/lib/hitobito/services/group.service';
import type { Payload } from 'payload';

interface StoredGroup {
  id: number;
  name: string;
  role_name: string;
  role_class: string;
}

const inGroup = (id: number): StoredGroup => ({
  id,
  name: `Gruppe ${String(id)}`,
  role_name: 'Externe/-r',
  role_class: 'Externer',
});

const role = (personId: number): GroupRole => ({
  personId,
  roleName: 'Externe/-r',
  roleClass: 'Externer',
});

type Answer = GroupRole[] | undefined | Error;

const source = (answers: Record<string, Answer>): AccessGroupSource => ({
  getGroupName: (id) => Promise.resolve(`Gruppe ${id}`),
  listRoles: (id): Promise<GroupRole[] | undefined> => {
    const answer = answers[id];
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
  },
});

/** A Payload holding the given people; `groupIdsOf` says what is stored for one afterwards. */
const fakePayload = (
  people: Record<number, StoredGroup[]>,
  brokenPerson?: number,
): { payload: Payload; update: jest.Mock; groupIdsOf: (personId: number) => number[] } => {
  const users = Object.entries(people).map(([id, groups]) => ({
    id: `user-${id}`,
    cevi_db_uuid: Number(id),
    groups,
  }));
  const update = jest.fn(({ id, data }: { id: string; data: { groups: StoredGroup[] } }) => {
    if (id === `user-${String(brokenPerson)}`) return Promise.reject(new Error('broken'));
    const user = users.find((candidate) => candidate.id === id);
    if (user !== undefined) user.groups = data.groups;
    return Promise.resolve();
  });
  return {
    payload: {
      find: () => Promise.resolve({ docs: [...users] }),
      update,
      jobs: { queue: jest.fn().mockResolvedValue({}) },
      logger: { warn: jest.fn(), error: jest.fn() },
    } as unknown as Payload,
    update,
    groupIdsOf: (personId) =>
      (users.find((user) => user.cevi_db_uuid === personId)?.groups ?? []).map(({ id }) => id),
  };
};

describe('syncAccessGroupMembers', () => {
  it('adds who joined, removes who left, and keeps every other group', async () => {
    const { payload, groupIdsOf } = fakePayload({
      1: [inGroup(10), inGroup(99)],
      2: [inGroup(99)],
    });

    const result = await syncAccessGroupMembers(payload, source({ 10: [role(2)], 20: [] }));

    expect(groupIdsOf(1)).toEqual([99]);
    expect(groupIdsOf(2)).toEqual([99, 10]);
    expect(result).toMatchObject({ read: 2, usersWritten: 2 });
  });

  it('counts everyone in a group once, also without a user here, and only where it could read', async () => {
    const { payload } = fakePayload({ 1: [inGroup(10)] });

    const { groupSizes } = await syncAccessGroupMembers(
      payload,
      source({ 10: [role(1), role(1), role(2)], 20: undefined }),
    );

    expect(groupSizes).toEqual({ 10: 2 });
  });

  it('writes nobody whose groups are unchanged', async () => {
    const { payload, update } = fakePayload({ 1: [inGroup(10), inGroup(99)] });

    await syncAccessGroupMembers(payload, source({ 10: [role(1)], 20: [] }));

    expect(update).not.toHaveBeenCalled();
  });

  it('leaves the members of a group it may not read or could not read', async () => {
    const { payload, groupIdsOf } = fakePayload({ 1: [inGroup(10)], 2: [inGroup(20)] });

    const refused = await syncAccessGroupMembers(payload, source({ 10: [role(1)], 20: undefined }));
    const broken = await syncAccessGroupMembers(
      payload,
      source({ 10: [role(1)], 20: new Error('timeout') }),
    );

    expect(groupIdsOf(2)).toEqual([20]);
    expect(refused).toMatchObject({ notReadable: [20], failed: [] });
    expect(broken).toMatchObject({ notReadable: [], failed: [20] });
  });

  it('changes nothing when Cevi.DB is down or shows every group empty', async () => {
    const { payload, update } = fakePayload({ 1: [inGroup(10)] });
    const down = new Error('down');

    await expect(syncAccessGroupMembers(payload, source({ 10: down, 20: down }))).rejects.toThrow(
      'could be read',
    );
    await expect(syncAccessGroupMembers(payload, source({ 10: [], 20: [] }))).rejects.toThrow(
      'refusing',
    );
    expect(update).not.toHaveBeenCalled();
  });

  it('goes on with the others when one person cannot be stored', async () => {
    const { payload, groupIdsOf } = fakePayload({ 1: [inGroup(10)], 2: [inGroup(10)] }, 1);

    const result = await syncAccessGroupMembers(payload, source({ 10: [], 20: [role(3)] }));

    expect(groupIdsOf(2)).toEqual([]);
    expect(result).toMatchObject({ usersWritten: 1, usersFailed: 1 });
  });
});
