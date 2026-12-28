jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    CEVIDB_GROUP_FULL_ADMIN: [541],
    CEVIDB_GROUP_WEB_CORE_TEAM: [105],
    CEVIDB_GROUP_TRANSLATION_TEAM: [],
    CEVIDB_GROUP_PROGRAM_TEAM: [],
    CEVIDB_GROUP_HELPER_POOL: [],
    CEVIDB_GROUP_REGION_MANAGERS: [],
    CEVIDB_GROUP_EMERGENCY_CENTER: [],
    CEVIDB_GROUP_SAFETY_TEAM: [],
    CEVIDB_GROUP_LVZ: [],
    BILLING_ADMIN_GROUP_ID: [540],
    CEVIDB_GROUP_MATERIAL_TEAM: [],
    CEVIDB_GROUP_HOF_DASHBOARD_REVIEWERS: [],
  },
}));

import { mcpKeyAccess } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-key-access';
import type { Access, PayloadRequest } from 'payload';

const ask = (rule: Access | undefined, groupId?: number): unknown =>
  rule?.({
    req: {
      user: groupId === undefined ? undefined : { id: 'u1', groups: [{ id: groupId }] },
      context: {},
    } as unknown as PayloadRequest,
  });

describe('who manages MCP keys', () => {
  const { create, delete: remove, read, update } = mcpKeyAccess;
  const own = { user: { equals: 'u1' } };

  it('lets a full admin see and manage every key', () => {
    expect([create, read, update, remove].map((rule) => ask(rule, 541))).toStrictEqual([
      true,
      true,
      true,
      true,
    ]);
  });

  it('keeps everybody else in the admin panel to their own keys', () => {
    expect(ask(create, 105)).toBe(true);
    expect([read, update, remove].map((rule) => ask(rule, 105))).toStrictEqual([own, own, own]);
  });

  it.each([
    ['a participant', 1],
    ['a visitor', undefined],
  ])('gives %s none', (_who, groupId) => {
    expect([create, read, update, remove].map((rule) => ask(rule, groupId))).toStrictEqual([
      false,
      false,
      false,
      false,
    ]);
  });
});
