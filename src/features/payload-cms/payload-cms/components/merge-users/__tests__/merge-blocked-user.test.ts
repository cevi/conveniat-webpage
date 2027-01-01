import { mergeUsersAction } from '@/features/payload-cms/payload-cms/components/merge-users/merge-users-action';

jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('next/headers', () => ({
  headers: (): Promise<Headers> => Promise.resolve(new Headers()),
}));
jest.mock('@/features/payload-cms/payload-cms/access-rules/roles', () => ({
  isFullAdmin: (): boolean => true,
}));

const mockPeople: Record<string, { id: string; fullName: string; cevi_db_uuid?: number }> = {
  admin: { id: 'admin', fullName: 'Ada Admin', cevi_db_uuid: 1 },
  old: { id: 'old', fullName: 'Lea Muster', cevi_db_uuid: 4711 },
  current: { id: 'current', fullName: 'Lea Muster', cevi_db_uuid: 4712 },
  imported: { id: 'imported', fullName: 'Lea Muster' },
};
const mockPayload = {
  auth: (): unknown => Promise.resolve({ user: mockPeople['admin'] }),
  findByID: ({ id }: { id: string }): unknown => Promise.resolve(mockPeople[id]),
};
jest.mock('payload', () => ({
  getPayload: (): unknown => Promise.resolve(mockPayload),
  createLocalReq: ({ user }: { user: unknown }): unknown =>
    Promise.resolve({ user, payload: mockPayload }),
}));
jest.mock('@/features/payload-cms/payload-cms/audit-log/record-audit-event', () => ({
  auditActorOf: (): unknown => ({ actorId: 'admin' }),
  withAuditEvent: (_event: unknown, change: () => unknown): unknown => change(),
}));

const mockBlocks = new Map<number, { ceviDbUuid: number; reason: string }>();
jest.mock('@/features/next-auth/user-blocks/user-blocks', () => ({
  createUserBlock: (block: { ceviDbUuid: number; reason: string }): unknown =>
    Promise.resolve(mockBlocks.set(block.ceviDbUuid, block)),
  findUserBlock: (id: number): unknown => Promise.resolve(mockBlocks.get(id) ?? null),
}));

const mockMergeUsers = jest.fn(() => Promise.resolve());
jest.mock('@/features/payload-cms/payload-cms/views/merge-users-data', () => ({
  mergeUsers: (): unknown => mockMergeUsers(),
}));

const block = (id: number): unknown =>
  mockBlocks.set(id, { ceviDbUuid: id, reason: 'Beleidigungen' });

beforeEach(() => {
  mockBlocks.clear();
  mockMergeUsers.mockClear();
});

it.each([4711, 4712])('blocks both Cevi.DB ids of a person when %i is blocked', async (id) => {
  block(id);

  await expect(mergeUsersAction({ sourceId: 'old', targetId: 'current' })).resolves.toEqual({
    ok: true,
  });

  expect(new Set(mockBlocks.keys())).toEqual(new Set([4711, 4712]));
  expect([...mockBlocks.values()].map(({ reason }) => reason)).toEqual([
    'Beleidigungen',
    'Beleidigungen',
  ]);
});

it('blocks nobody when neither is blocked, or when the id moves along with the user', async () => {
  await mergeUsersAction({ sourceId: 'old', targetId: 'current' });
  expect(mockBlocks.size).toBe(0);

  block(4711);
  await mergeUsersAction({ sourceId: 'old', targetId: 'imported' });
  expect([...mockBlocks.keys()]).toEqual([4711]);
});

it.each(['admin', 'ADMIN'])('does not merge a blocked person into the admin, as %s', async (id) => {
  block(4711);

  await expect(mergeUsersAction({ sourceId: 'old', targetId: id })).resolves.toMatchObject({
    ok: false,
  });

  expect(mockMergeUsers).not.toHaveBeenCalled();
  expect([...mockBlocks.keys()]).toEqual([4711]);
});

it('does not merge the admin away by an id in capitals', async () => {
  await expect(mergeUsersAction({ sourceId: 'ADMIN', targetId: 'current' })).resolves.toMatchObject(
    { ok: false },
  );

  expect(mockMergeUsers).not.toHaveBeenCalled();
});
