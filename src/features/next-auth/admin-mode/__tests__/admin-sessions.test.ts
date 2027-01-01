import {
  endAdminSession,
  endAdminSessionsOfAppSession,
  endAdminSessionsOfUser,
  findOpenAdminSession,
  startAdminSession,
} from '@/features/next-auth/admin-mode/admin-sessions';

jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { ADMIN_MODE_HOURS: 8, ADMIN_MODE_IDLE_MINUTES: 60 },
}));
jest.mock('@/lib/telemetry/metrics', () => ({
  defineCounter: (): { add: () => void } => ({ add: (): void => {} }),
}));
const mockEvent = jest.fn<Promise<void>, unknown[]>(() => Promise.resolve());
jest.mock('@/features/next-auth/admin-mode/admin-mode-events', () => ({
  recordAdminModeEvent: (...input: unknown[]): unknown => mockEvent(...input),
}));

interface Row {
  id: string;
  userId: string;
  userName: string;
  appSessionId: string;
  createdAt: Date;
  lastUsedAt: Date;
  expires: Date;
  endedAt: Date | null;
  endReason: string | null;
  country: string | null;
}

const mockRows = new Map<string, Row>();
let mockPostgresDown = false;
const mockFindUnique = jest.fn(({ where }: { where: { id: string } }) => {
  if (mockPostgresDown) return Promise.reject(new Error('Postgres is away'));
  return Promise.resolve(mockRows.get(where.id) ?? null);
});
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: {
    adminSession: {
      create: ({
        data,
      }: {
        data: Pick<Row, 'userId' | 'userName' | 'appSessionId' | 'expires'>;
      }): unknown => {
        const row: Row = {
          ...data,
          id: `admin-${mockRows.size + 1}`,
          createdAt: new Date(),
          lastUsedAt: new Date(),
          endedAt: null,
          endReason: null,
          country: null,
        };
        mockRows.set(row.id, row);
        return Promise.resolve(row);
      },
      findUnique: (input: { where: { id: string } }): unknown => mockFindUnique(input),
      findMany: ({ where }: { where: { appSessionId?: string; userId?: string } }): unknown =>
        Promise.resolve(
          [...mockRows.values()].filter(
            (row) =>
              row.appSessionId === (where.appSessionId ?? row.appSessionId) &&
              row.userId === (where.userId ?? row.userId) &&
              row.endedAt === null,
          ),
        ),
      update: ({ where, data }: { where: { id: string }; data: Partial<Row> }): unknown => {
        const row = mockRows.get(where.id);
        if (row !== undefined) Object.assign(row, data);
        return Promise.resolve(row);
      },
      updateMany: ({
        where,
        data,
      }: {
        where: { id: string; endedAt: null };
        data: Partial<Row>;
      }): unknown => {
        const row = mockRows.get(where.id);
        if (row?.endedAt !== null) return Promise.resolve({ count: 0 });
        Object.assign(row, data);
        return Promise.resolve({ count: 1 });
      },
    },
  },
}));
const mockCache = new Map<string, string>();
let mockRedisDown = false;
jest.mock('@/lib/db/redis', () => ({
  redis: {
    set: (key: string, value: string): Promise<string> => {
      if (mockRedisDown) return Promise.reject(new Error('Redis is away'));
      mockCache.set(key, value);
      return Promise.resolve('OK');
    },
    get: (key: string): Promise<string | null> =>
      mockRedisDown
        ? Promise.reject(new Error('Redis is away'))
        : Promise.resolve(mockCache.get(key) ?? null),
    del: (key: string): Promise<number> => Promise.resolve(mockCache.delete(key) ? 1 : 0),
  },
}));

const owner = { userId: 'user-1', userName: 'Pia Muster', appSessionId: 'session-1' };
const holder = { userId: 'user-1', appSessionId: 'session-1' };
const HOUR = 60 * 60 * 1000;

let now = new Date('2027-01-01T09:00:00Z').getTime();

beforeEach(() => {
  mockRows.clear();
  mockCache.clear();
  mockPostgresDown = false;
  mockRedisDown = false;
  jest.clearAllMocks();
  now += 24 * HOUR;
  jest.useFakeTimers({ doNotFake: ['setTimeout', 'setImmediate', 'nextTick', 'queueMicrotask'] });
  jest.setSystemTime(now);
});

afterEach(() => {
  jest.useRealTimers();
});

/** Moves the clock on. */
const wait = (milliseconds: number): void => {
  now += milliseconds;
  jest.setSystemTime(now);
};

describe('admin sessions', () => {
  it('counts for the token of the login that opened it, and no other', async () => {
    const id = await startAdminSession(owner);

    await expect(findOpenAdminSession(id, holder)).resolves.toMatchObject({ id, userId: 'user-1' });
    await expect(
      findOpenAdminSession(id, { userId: 'user-1', appSessionId: 'session-2' }),
    ).resolves.toBeUndefined();
    await expect(
      findOpenAdminSession(id, { userId: 'user-2', appSessionId: 'session-1' }),
    ).resolves.toBeUndefined();
  });

  it('answers from Redis alone while it is open', async () => {
    const id = await startAdminSession(owner);
    await findOpenAdminSession(id, holder);
    expect(mockFindUnique).not.toHaveBeenCalled();
  });

  it('ends after an hour without use, and records why', async () => {
    const id = await startAdminSession(owner);
    wait(HOUR);

    await expect(findOpenAdminSession(id, holder)).resolves.toBeUndefined();
    expect(mockRows.get(id)).toMatchObject({ endReason: 'idle' });
    expect(mockEvent).toHaveBeenCalledWith(
      'admin-mode-ended',
      expect.objectContaining({ appSessionId: 'session-1' }),
      { adminModeEnd: 'idle' },
      undefined,
    );
  });

  it('ends eight hours after the login, however much it is used', async () => {
    const id = await startAdminSession(owner);
    for (let hour = 0; hour < 8; hour++) {
      wait(HOUR - 60_000);
      await expect(findOpenAdminSession(id, holder)).resolves.toBeDefined();
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    wait(9 * 60_000);

    await expect(findOpenAdminSession(id, holder)).resolves.toBeUndefined();
    expect(mockRows.get(id)).toMatchObject({ endReason: 'expired' });
  });

  it('ends on every replica at once, because an ended session leaves Redis', async () => {
    const id = await startAdminSession(owner);
    await endAdminSession(id, 'ended');

    expect(mockCache.size).toBe(0);
    await expect(findOpenAdminSession(id, holder)).resolves.toBeUndefined();
  });

  it('asks Postgres when Redis cannot answer', async () => {
    const id = await startAdminSession(owner);
    mockRedisDown = true;
    await expect(findOpenAdminSession(id, holder)).resolves.toMatchObject({ id });
  });

  it('refuses when neither Redis nor Postgres can answer', async () => {
    const id = await startAdminSession(owner);
    mockRedisDown = true;
    mockPostgresDown = true;
    await expect(findOpenAdminSession(id, holder)).resolves.toBeUndefined();
  });

  it('remembers a closed session for a minute, so a stale token does not reach Postgres every time', async () => {
    await expect(findOpenAdminSession('gone', holder)).resolves.toBeUndefined();
    await expect(findOpenAdminSession('gone', holder)).resolves.toBeUndefined();
    expect(mockFindUnique).toHaveBeenCalledTimes(1);
  });

  it('ends the admin sessions of an app session once, as after a report', async () => {
    const id = await startAdminSession(owner);
    await endAdminSessionsOfAppSession('session-1', 'reported');
    await endAdminSessionsOfAppSession('session-1', 'reported');

    expect(mockRows.get(id)).toMatchObject({ endReason: 'reported' });
    expect(mockEvent).toHaveBeenCalledTimes(1);
  });

  it('ends the admin sessions of a blocked person, and the entry names who blocked them', async () => {
    const id = await startAdminSession(owner);
    const admin = { userId: 'other', userName: 'Ada Admin', roles: [] };
    await endAdminSessionsOfUser(owner.userId, admin);

    expect(mockRows.get(id)).toMatchObject({ endReason: 'revoked' });
    expect(mockEvent).toHaveBeenCalledWith(
      'admin-mode-ended',
      expect.anything(),
      { adminModeEnd: 'revoked' },
      admin,
    );
  });
});
