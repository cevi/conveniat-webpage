import {
  blockUserAction,
  unblockUserAction,
} from '@/features/payload-cms/payload-cms/components/user-block/user-block-actions';

jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('next/headers', () => ({
  headers: (): Promise<Headers> => Promise.resolve(new Headers()),
}));

const ADMIN = { id: 'admin', fullName: 'Ada Admin' };
const mockSignedIn = { user: ADMIN as typeof ADMIN | null, isFullAdmin: true };
jest.mock('@/features/payload-cms/payload-cms/access-rules/roles', () => ({
  isFullAdmin: (): boolean => mockSignedIn.isFullAdmin,
}));

const mockPeople: Record<string, { id: string; fullName: string; cevi_db_uuid?: number }> = {
  admin: { id: 'admin', fullName: 'Ada Admin', cevi_db_uuid: 1 },
  ADMIN: { id: 'admin', fullName: 'Ada Admin', cevi_db_uuid: 1 },
  lea: { id: 'lea', fullName: 'Lea Muster', cevi_db_uuid: 4711 },
  imported: { id: 'imported', fullName: 'Ivo Import' },
};
let mockUsersFound = [{ id: 'lea' }];
const mockPayload = {
  auth: (): unknown => Promise.resolve({ user: mockSignedIn.user }),
  findByID: ({ id }: { id: string }): unknown => Promise.resolve(mockPeople[id]),
  find: (): unknown => Promise.resolve({ docs: mockUsersFound }),
};
jest.mock('payload', () => ({
  getPayload: (): unknown => Promise.resolve(mockPayload),
  createLocalReq: ({ user }: { user: unknown }): unknown =>
    Promise.resolve({ user, payload: mockPayload }),
}));

const mockAudit = jest.fn<Promise<void>, [Record<string, unknown>]>(() => Promise.resolve());
jest.mock('@/features/payload-cms/payload-cms/audit-log/record-audit-event', () => ({
  auditActorOf: (): unknown => ({ actorId: 'admin', actorName: 'Ada Admin' }),
  withAuditEvent: async (
    event: Record<string, unknown>,
    change: () => unknown,
  ): Promise<unknown> => {
    await mockAudit(event);
    return change();
  },
}));

const mockEndAdminSessions = jest.fn<Promise<void>, unknown[]>(() => Promise.resolve());
jest.mock('@/features/next-auth/admin-mode/admin-sessions', () => ({
  endAdminSessionsOfUser: (...input: unknown[]): unknown => mockEndAdminSessions(...input),
}));

const mockBlocks = new Map<number, Record<string, unknown>>();
jest.mock('@/features/next-auth/user-blocks/user-blocks', () => ({
  createUserBlock: (block: { ceviDbUuid: number }): unknown => {
    const stored = { ...block, createdAt: new Date('2027-07-25T10:00:00Z') };
    mockBlocks.set(block.ceviDbUuid, stored);
    return Promise.resolve(stored);
  },
  findUserBlock: (id: number): unknown => Promise.resolve(mockBlocks.get(id) ?? null),
  deleteUserBlock: (id: number): unknown => Promise.resolve(mockBlocks.delete(id)),
}));

beforeEach(() => {
  mockBlocks.clear();
  mockUsersFound = [{ id: 'lea' }];
  mockAudit.mockReset();
  mockAudit.mockResolvedValue();
  mockSignedIn.user = ADMIN;
  mockSignedIn.isFullAdmin = true;
});

describe('blocking a person', () => {
  it('blocks them, and the audit log says who did it but not why', async () => {
    const block = await blockUserAction({ userId: 'lea', reason: ' Beleidigungen im Chat ' });

    expect(block).toMatchObject({ reason: 'Beleidigungen im Chat', blockedByName: 'Ada Admin' });
    expect(mockBlocks.has(4711)).toBe(true);
    expect(mockEndAdminSessions).toHaveBeenCalledWith(
      'lea',
      expect.objectContaining({ userId: 'admin' }),
    );
    const entry = mockAudit.mock.calls[0]?.[0];
    expect(entry).toMatchObject({ actorId: 'admin', action: 'user-blocked', targetId: 'lea' });
    expect(JSON.stringify(entry)).not.toContain('Beleidigungen');
  });

  it.each([
    ['oneself', { userId: 'admin', reason: 'Test' }],
    ['oneself by an id in capitals', { userId: 'ADMIN', reason: 'Test' }],
    ['somebody without a Cevi.DB id', { userId: 'imported', reason: 'Test' }],
    ['somebody without a reason', { userId: 'lea', reason: '  ' }],
  ])('does not block %s', async (_, input) => {
    await expect(blockUserAction(input)).resolves.toBeUndefined();
    expect(mockBlocks.size).toBe(0);
  });

  it('keeps the first block when two full admins block the same person', async () => {
    await blockUserAction({ userId: 'lea', reason: 'Erster Grund' });

    await expect(
      blockUserAction({ userId: 'lea', reason: 'Zweiter Grund' }),
    ).resolves.toMatchObject({ reason: 'Erster Grund' });
    expect(mockAudit).toHaveBeenCalledTimes(1);
  });

  it('blocks nobody when the audit log cannot be written', async () => {
    mockAudit.mockRejectedValue(new Error('no audit log'));
    await expect(blockUserAction({ userId: 'lea', reason: 'Test' })).resolves.toBeUndefined();
    expect(mockBlocks.size).toBe(0);
  });

  it('is for full admins only, and so is unblocking', async () => {
    mockBlocks.set(4711, {});
    mockSignedIn.isFullAdmin = false;
    await expect(blockUserAction({ userId: 'lea', reason: 'Test' })).resolves.toBeUndefined();
    await expect(unblockUserAction(4711)).resolves.toBe(false);
    expect(mockBlocks.size).toBe(1);
    expect(mockAudit).not.toHaveBeenCalled();
  });
});

it('unblocks a person once, with one entry', async () => {
  mockBlocks.set(4711, {});

  await expect(unblockUserAction(4711)).resolves.toBe(true);
  await expect(unblockUserAction(4711)).resolves.toBe(true);

  expect(mockBlocks.size).toBe(0);
  expect(mockAudit).toHaveBeenCalledTimes(1);
  expect(mockAudit.mock.calls[0]?.[0]).toMatchObject({ action: 'user-unblocked', targetId: 'lea' });
});

it('names the Cevi.DB id in the entry when the user was merged away', async () => {
  mockBlocks.set(4711, {});
  mockUsersFound = [];

  await expect(unblockUserAction(4711)).resolves.toBe(true);

  expect(mockAudit.mock.calls[0]?.[0]).toMatchObject({ targetName: 'Cevi.DB 4711' });
});
