jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    CEVIDB_GROUP_FULL_ADMIN: [541],
    CEVIDB_GROUP_WEB_CORE_TEAM: [],
    CEVIDB_GROUP_TRANSLATION_TEAM: [],
    CEVIDB_GROUP_PROGRAM_TEAM: [],
    CEVIDB_GROUP_HELPER_POOL: [],
    CEVIDB_GROUP_REGION_MANAGERS: [],
    CEVIDB_GROUP_EMERGENCY_CENTER: [],
    CEVIDB_GROUP_SAFETY_TEAM: [],
    CEVIDB_GROUP_INTERNATIONAL_TEAM: [],
    CEVIDB_GROUP_LOGISTICS_TEAM: [],
    CEVIDB_GROUP_LVZ: [],
    BILLING_ADMIN_GROUP_ID: [],
    CEVIDB_GROUP_MATERIAL_TEAM: [],
    CEVIDB_GROUP_HOF_DASHBOARD_REVIEWERS: [],
  },
}));
const createMany = jest.fn();
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: {
    auditEvent: { createMany: (...input: unknown[]): unknown => createMany(...input) as unknown },
    auditAddress: { createMany: (): Promise<{ count: number }> => Promise.resolve({ count: 1 }) },
  },
}));
/** The keys Redis holds for the hour. */
const redisKeys = new Set<string>();
const redisFails = { value: false };
jest.mock('@/lib/db/redis', () => ({
  redis: {
    set: (key: string): Promise<string | null> => {
      if (redisFails.value) return Promise.reject(new Error('no Redis'));
      if (redisKeys.has(key)) return Promise.resolve(null);
      redisKeys.add(key);
      return Promise.resolve('OK');
    },
  },
}));
jest.mock('@/utils/server-logger', () => ({
  createLogger: (): object => ({ error: jest.fn(), warn: jest.fn(), info: jest.fn() }),
}));

import { ADMIN_SESSIONS_ENTITY } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import { flushAuditEvents } from '@/features/payload-cms/payload-cms/audit-log/record-audit-event';
import { recordPeopleShown } from '@/features/payload-cms/payload-cms/audit-log/record-people-shown';
import type { PayloadRequest } from 'payload';

const requestOf = (headers: Record<string, string> = {}): PayloadRequest =>
  ({
    user: { id: 'u1', fullName: 'Lea Muster', nickname: 'Funke', groups: [{ id: 541 }] },
    payloadAPI: 'local',
    context: {},
    headers: new Headers(headers),
  }) as unknown as PayloadRequest;

const show = (ids: string[], request = requestOf()): Promise<void> =>
  recordPeopleShown(request, { area: 'login', entity: ADMIN_SESSIONS_ENTITY, ids });

const written = async (): Promise<Record<string, unknown>[]> => {
  await flushAuditEvents();
  return createMany.mock.calls.flatMap(([{ data }]: [{ data: Record<string, unknown>[] }]) => data);
};

beforeEach(() => {
  jest.clearAllMocks();
  redisKeys.clear();
  redisFails.value = false;
  createMany.mockResolvedValue({ count: 1 });
});

it('records whom a page showed, without the person themselves', async () => {
  await show(['u1', 'u2', 'u3', 'u2']);
  expect(await written()).toEqual([
    expect.objectContaining({
      actorId: 'u1',
      actorRoles: ['full-admin'],
      area: 'login',
      action: 'listed',
      entity: 'admin/sessions',
      details: expect.objectContaining({ count: 2, ids: ['u2', 'u3'] }) as unknown,
    }),
  ]);
});

it('writes the same people once an hour, and a page with somebody new again', async () => {
  await show(['u2', 'u3']);
  await show(['u3', 'u2']);
  await show(['u2', 'u3', 'u4']);
  const entries = await written();
  expect(entries.map((entry) => (entry['details'] as { ids: string[] }).ids)).toEqual([
    ['u2', 'u3'],
    ['u2', 'u3', 'u4'],
  ]);
});

it.each([
  ['a page that showed only the person themselves', ['u1'], {}],
  ['a page that showed nobody', [], {}],
  ['a page loaded ahead', ['u2'], { 'next-router-prefetch': '1' }],
])('leaves out %s', async (_what, ids, headers) => {
  await show(ids, requestOf(headers));
  expect(await written()).toEqual([]);
});

it('records every opening without Redis, and never fails the page', async () => {
  redisFails.value = true;
  await show(['u2']);
  await show(['u2']);
  expect(await written()).toHaveLength(2);
  createMany.mockRejectedValue(new Error('no database'));
  await expect(show(['u3'])).resolves.toBeUndefined();
  await expect(flushAuditEvents()).resolves.toBeUndefined();
});
