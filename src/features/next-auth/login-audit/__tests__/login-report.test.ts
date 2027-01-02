import { reportLogin } from '@/features/next-auth/login-audit/login-report';
import type { Payload } from 'payload';

jest.mock('@/features/next-auth/login-audit/login-report-token', () => ({
  readLoginReportToken: (token?: string): string | undefined =>
    token === 'good' ? 'event-1' : undefined,
}));
const mockRecord = jest.fn<Promise<void>, unknown[]>(() => Promise.resolve());
jest.mock('@/features/next-auth/login-audit/login-events', () => ({
  recordSessionEvent: (...input: unknown[]): unknown => mockRecord(...input),
}));
const mockAlert = jest.fn<Promise<void>, unknown[]>(() => Promise.resolve());
jest.mock('@/features/next-auth/login-audit/login-watch', () => ({
  alertFullAdmins: (...input: unknown[]): unknown => mockAlert(...input),
  loginFactsOf: (): unknown => ({}),
}));
const mockRevoke = jest.fn<Promise<void>, [string]>(() => Promise.resolve());
jest.mock('@/features/next-auth/login-audit/revoked-sessions', () => ({
  revokeSession: (sessionId: string): unknown => mockRevoke(sessionId),
}));
const mockEndAdminMode = jest.fn<Promise<void>, [string, string]>(() => Promise.resolve());
jest.mock('@/features/next-auth/admin-mode/admin-sessions', () => ({
  endAdminSessionsOfAppSession: (sessionId: string, reason: string): unknown =>
    mockEndAdminMode(sessionId, reason),
}));
jest.mock('@/features/payload-cms/payload-cms/audit-log/audit-addresses', () => ({
  findAuditAddresses: (): unknown => Promise.resolve(new Map()),
}));
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: {
    auditEvent: {
      findFirst: (): unknown =>
        Promise.resolve({
          id: 'event-1',
          actorId: 'editor-1',
          actorName: 'Pia Muster',
          actorRoles: [],
          targetId: 'session-1',
          createdAt: new Date('2026-12-30T13:00:00Z'),
          details: { login: { browser: 'Firefox', os: 'Windows' } },
        }),
    },
  },
}));
const mockStore = new Map<string, string>();
jest.mock('@/lib/db/redis', () => ({
  redis: {
    set: (key: string, value: string, ...options: unknown[]): Promise<string | null> => {
      if (options.includes('NX') && mockStore.has(key)) return Promise.resolve(null);
      mockStore.set(key, value);
      return Promise.resolve('OK');
    },
    del: (key: string): Promise<number> => Promise.resolve(mockStore.delete(key) ? 1 : 0),
    exists: (key: string): Promise<number> => Promise.resolve(mockStore.has(key) ? 1 : 0),
  },
}));

const payload = {} as Payload;

beforeEach(() => {
  mockStore.clear();
  jest.clearAllMocks();
});

describe('reportLogin', () => {
  it('ends the session and alerts the full admins once, however often the button is pressed', async () => {
    expect(await reportLogin(payload, 'good')).toBe(true);
    expect(await reportLogin(payload, 'good')).toBe(true);

    expect(mockRevoke).toHaveBeenCalledTimes(1);
    expect(mockRevoke).toHaveBeenCalledWith('session-1');
    expect(mockEndAdminMode).toHaveBeenCalledWith('session-1', 'reported');
    expect(mockAlert).toHaveBeenCalledTimes(1);
  });

  it('does the whole report again when the first try failed halfway', async () => {
    mockRevoke.mockRejectedValueOnce(new Error('Redis is away'));
    await expect(reportLogin(payload, 'good')).rejects.toThrow('Redis is away');
    expect(mockAlert).not.toHaveBeenCalled();

    expect(await reportLogin(payload, 'good')).toBe(true);
    expect(mockRevoke).toHaveBeenCalledTimes(2);
    expect(mockAlert).toHaveBeenCalledTimes(1);
  });

  it('does the report again when it stopped while writing the audit log', async () => {
    mockRecord.mockRejectedValueOnce(new Error('Postgres is away'));
    await expect(reportLogin(payload, 'good')).rejects.toThrow('Postgres is away');

    expect(await reportLogin(payload, 'good')).toBe(true);
    expect(mockRevoke).toHaveBeenCalledTimes(2);
    expect(mockAlert).toHaveBeenCalledTimes(1);
  });

  it('refuses a link that names no login', async () => {
    expect(await reportLogin(payload, 'forged')).toBe(false);
    expect(mockRevoke).not.toHaveBeenCalled();
  });

  it('keeps the report when only the alert of the full admins fails', async () => {
    mockAlert.mockRejectedValueOnce(new Error('Mongo is away'));
    expect(await reportLogin(payload, 'good')).toBe(true);
    expect(await reportLogin(payload, 'good')).toBe(true);

    expect(mockRevoke).toHaveBeenCalledTimes(1);
    expect(mockRecord.mock.calls.map(([action]) => action)).toEqual([
      'login-reported',
      'session-revoked',
    ]);
  });
});
