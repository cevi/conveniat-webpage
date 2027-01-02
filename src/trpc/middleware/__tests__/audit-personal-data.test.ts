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
    CEVIDB_GROUP_LVZ: [],
    BILLING_ADMIN_GROUP_ID: [],
    CEVIDB_GROUP_MATERIAL_TEAM: [],
    CEVIDB_GROUP_HOF_DASHBOARD_REVIEWERS: [],
    CEVIDB_GROUP_LOGISTICS_TEAM: [],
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
/** What Redis holds: a key set once an hour, and the counters of refusals. */
const redisKeys = new Map<string, number>();
jest.mock('@/lib/db/redis', () => ({
  redis: {
    set: (key: string): Promise<string | null> => {
      if (redisKeys.has(key)) return Promise.resolve(null);
      redisKeys.set(key, 1);
      return Promise.resolve('OK');
    },
    incr: (key: string): Promise<number> => {
      const count = (redisKeys.get(key) ?? 0) + 1;
      redisKeys.set(key, count);
      return Promise.resolve(count);
    },
    expire: (): Promise<number> => Promise.resolve(1),
  },
}));
jest.mock('@/utils/server-logger', () => ({
  createLogger: (): object => ({ error: jest.fn(), warn: jest.fn(), info: jest.fn() }),
}));
jest.mock('next/headers', () => ({
  headers: (): Promise<Headers> => Promise.resolve(new Headers({ 'x-forwarded-for': '192.0.2.9' })),
}));

import { flushAuditEvents } from '@/features/payload-cms/payload-cms/audit-log/record-audit-event';
import { auditProcedure, peopleIn, valuesAt } from '@/trpc/middleware/audit-personal-data';

const LEADER = { uuid: 'u1', name: 'Lea Muster', email: 'lea@example.org', group_ids: [541] };

type Outcome =
  { ok: true; data: unknown } | { ok: false; error: { code: string; message: string } };

const call = (path: string, outcome: Outcome, input: unknown = {}): Promise<Outcome> =>
  auditProcedure({
    path,
    user: LEADER,
    getRawInput: () => Promise.resolve(input),
    next: () => Promise.resolve(outcome),
  });

const written = async (): Promise<Record<string, unknown>[]> => {
  await flushAuditEvents();
  return createMany.mock.calls.flatMap(([{ data }]: [{ data: Record<string, unknown>[] }]) => data);
};

/** One field of every entry written. */
const fieldOfEach = async (field: string): Promise<unknown[]> => {
  const all = await written();
  return all.map((entry) => entry[field]);
};

/** The first entry, see `written`. */
const first = async (): Promise<Record<string, unknown> | undefined> => {
  const all = await written();
  return all[0];
};

const CONTACTS = [
  { userId: 'u2', name: 'Kim Beispiel' },
  { userId: 'u3', name: 'Noa Muster' },
];

beforeEach(() => {
  jest.clearAllMocks();
  redisKeys.clear();
  createMany.mockResolvedValue({ count: 1 });
});

describe('valuesAt', () => {
  it('follows lists and fields', () => {
    const answer = {
      items: [
        { senderId: 'a', reactions: [{ userId: 'b' }, { userId: 'c' }] },
        { senderId: 'd', reactions: [] },
        { senderId: 'e' },
      ],
    };
    expect(valuesAt(answer, 'items[].senderId')).toEqual(['a', 'd', 'e']);
    expect(valuesAt(answer, 'items[].reactions[].userId')).toEqual(['b', 'c']);
    expect(valuesAt(CONTACTS, '[].userId')).toEqual(['u2', 'u3']);
    expect(valuesAt(undefined, 'items[].senderId')).toEqual([]);
  });

  it('takes each person once, and never the system', () => {
    const answer = { messages: [{ senderId: 'system' }, { senderId: 'u2' }, { senderId: 'u2' }] };
    expect(peopleIn(answer, ['messages[].senderId'])).toEqual(['u2']);
  });
});

describe('auditProcedure', () => {
  it('records whom an answer showed, as an entry of the app', async () => {
    await call('chat.contacts', { ok: true, data: CONTACTS });
    expect(await written()).toEqual([
      expect.objectContaining({
        actorId: 'u1',
        actorRoles: ['full-admin'],
        channel: 'app',
        area: 'people',
        action: 'listed',
        entity: 'app/chat.contacts',
        details: { count: 2, ids: ['u2', 'u3'], origin: { network: '192.0.2.0/24' } },
      }),
    ]);
    expect(JSON.stringify(await written())).not.toContain('Kim');
  });

  it('names what the call was about', async () => {
    await call(
      'chat.getChatMemberList',
      { ok: true, data: { items: [{ id: 'u2' }] } },
      { chatId: 'c1' },
    );
    expect(await first()).toMatchObject({ targetId: 'c1', area: 'chat' });
  });

  it('writes the same answer to the same person once an hour, and every new one', async () => {
    await call('chat.contacts', { ok: true, data: CONTACTS });
    await call('chat.contacts', { ok: true, data: CONTACTS });
    await call('chat.contacts', { ok: true, data: [...CONTACTS, { userId: 'u4' }] });
    expect(await fieldOfEach('details')).toEqual([
      expect.objectContaining({ count: 2, ids: ['u2', 'u3'] }),
      expect.objectContaining({ count: 3, ids: ['u2', 'u3', 'u4'] }),
    ]);
  });

  it('leaves out an answer that showed nobody, unless it shows names alone', async () => {
    await call('chat.contacts', { ok: true, data: [] });
    await call('forum.getForumProtocolList', { ok: true, data: [{ actorName: 'Kim' }] });
    expect(await fieldOfEach('entity')).toEqual(['app/forum.getForumProtocolList']);
  });

  it('records a refusal by the rules, and not any other error', async () => {
    await call('admin.searchUsers', { ok: false, error: { code: 'FORBIDDEN', message: '' } });
    await call('admin.searchUsers', { ok: false, error: { code: 'BAD_REQUEST', message: '' } });
    expect(await written()).toEqual([
      expect.objectContaining({
        outcome: 'denied',
        entity: 'app/admin.searchUsers',
        details: expect.objectContaining({ error: 'FORBIDDEN', attempts: 1 }) as unknown,
      }),
    ]);
  });

  it('leaves a procedure that writes its own entry to itself, but records its refusals', async () => {
    await call('admin.getAlertReporter', { ok: true, data: { name: 'Kim' } });
    await call('admin.getAlertReporter', {
      ok: false,
      error: { code: 'UNAUTHORIZED', message: '' },
    });
    expect(await fieldOfEach('outcome')).toEqual(['denied']);
  });

  it('leaves out every procedure not listed', async () => {
    await call('appContent.getDashboardConfig', { ok: true, data: [{ userId: 'u2' }] });
    expect(await written()).toEqual([]);
  });

  it('hands the answer back unchanged, also when the log is not available', async () => {
    createMany.mockRejectedValue(new Error('no database'));
    const outcome: Outcome = { ok: true, data: CONTACTS };
    await expect(call('chat.contacts', outcome)).resolves.toBe(outcome);
    await expect(flushAuditEvents()).resolves.toBeUndefined();
  });
});
