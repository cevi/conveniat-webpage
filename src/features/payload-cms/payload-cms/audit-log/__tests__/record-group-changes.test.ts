const record = jest.fn();
jest.mock('@/features/payload-cms/payload-cms/audit-log/record-audit-event', () => ({
  recordAuditEventIfPossible: (...input: unknown[]): unknown => record(...input) as unknown,
}));
jest.mock('@/features/payload-cms/payload-cms/access-rules/roles', () => ({
  getAdminPanelGroupIds: (): number[] => [540, 541],
}));

import { recordGroupChanges } from '@/features/payload-cms/payload-cms/audit-log/record-group-changes';

const groups = (
  ...ids: number[]
): { id: number; name: string; role_name: string; role_class: string }[] =>
  ids.map((id) => ({ id, name: `Gruppe ${id}`, role_name: 'Mitglied', role_class: 'Group::Role' }));

beforeEach(() => jest.clearAllMocks());

it('records the groups with rights a login brought and took', async () => {
  await recordGroupChanges('u1', groups(1, 540), groups(2, 541));
  expect(record).toHaveBeenCalledWith(
    expect.objectContaining({
      actorId: null,
      targetId: 'u1',
      details: { groupsAdded: [541], groupsRemoved: [540] },
    }),
  );
});

it('leaves out the groups that open nothing, and a login that changed none', async () => {
  await recordGroupChanges('u1', groups(1, 541), groups(2, 541));
  await recordGroupChanges('u1', groups(541), groups(541));
  expect(record).not.toHaveBeenCalled();
});
