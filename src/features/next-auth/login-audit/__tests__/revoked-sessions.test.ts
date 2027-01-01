import {
  isFirstEndOfRevokedSession,
  isSessionRevoked,
  revokeSession,
} from '@/features/next-auth/login-audit/revoked-sessions';

jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { CEVI_DB_REFRESH_TOKEN_LIFETIME_DAYS: 7 },
}));

const mockStore = new Map<string, string>();
const mockExists = jest.fn((key: string) => Promise.resolve(mockStore.has(key) ? 1 : 0));
jest.mock('@/lib/db/redis', () => ({
  redis: {
    set: (key: string, value: string, ...options: unknown[]): Promise<string | null> => {
      if (options.includes('NX') && mockStore.has(key)) return Promise.resolve(null);
      mockStore.set(key, value);
      return Promise.resolve('OK');
    },
    exists: (key: string): unknown => mockExists(key),
  },
}));

beforeEach(() => {
  mockStore.clear();
  jest.clearAllMocks();
});

describe('revoked sessions', () => {
  it('ends a revoked session and keeps the others', async () => {
    await revokeSession('stolen');
    expect(await isSessionRevoked('stolen')).toBe(true);
    expect(await isSessionRevoked('own')).toBe(false);
    expect(await isSessionRevoked()).toBe(false);
  });

  it('asks Redis once a minute for a session that was not revoked', async () => {
    await isSessionRevoked('busy');
    await isSessionRevoked('busy');
    expect(mockExists).toHaveBeenCalledTimes(1);
  });

  it('sees a revocation at once, even right after a check', async () => {
    expect(await isSessionRevoked('later')).toBe(false);
    await revokeSession('later');
    expect(await isSessionRevoked('later')).toBe(true);
  });

  it('keeps the session when Redis cannot answer', async () => {
    mockExists.mockRejectedValueOnce(new Error('Redis is away'));
    expect(await isSessionRevoked('unknown')).toBe(false);
  });

  it('ends a revoked session at Cevi.DB once, however often its cookie comes back', async () => {
    await revokeSession('stolen');
    expect(await isFirstEndOfRevokedSession('stolen')).toBe(true);
    expect(await isFirstEndOfRevokedSession('stolen')).toBe(false);
  });
});
