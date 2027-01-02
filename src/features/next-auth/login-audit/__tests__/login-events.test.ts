import { recordFailedLogin } from '@/features/next-auth/login-audit/login-events';

jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { GEOIP_DATABASE_PATH: '/nowhere' },
}));

const mockCreate = jest.fn<Promise<{ id: string }>, [unknown]>(() => Promise.resolve({ id: 'id' }));
const mockAddress = jest.fn<Promise<unknown>, [unknown]>(() => Promise.resolve({}));
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: {
    auditEvent: { create: (input: unknown): unknown => mockCreate(input) },
    auditAddress: { createMany: (input: unknown): unknown => mockAddress(input) },
  },
}));
jest.mock('@/features/payload-cms/payload-cms/access-rules/roles', () => ({
  getRolesOfGroups: (): string[] => [],
  getUserGroups: (): unknown[] => [],
}));
jest.mock('@/features/payload-cms/payload-cms/plugins/mcp/mcp-key-context', () => ({
  mcpKeyIdOf: (): undefined => undefined,
}));

const mockCounters = new Map<string, number>();
jest.mock('@/lib/db/redis', () => ({
  redis: {
    multi: (): unknown => {
      const keys: string[] = [];
      const chain = {
        incr: (key: string): unknown => {
          keys.push(key);
          return chain;
        },
        expire: (): unknown => chain,
        exec: (): Promise<[null, number][]> =>
          Promise.resolve(
            keys.flatMap((key) => {
              const count = (mockCounters.get(key) ?? 0) + 1;
              mockCounters.set(key, count);
              return [
                [null, count],
                [null, 1],
              ];
            }),
          ),
      };
      return chain;
    },
  },
}));

const failure = (ip: string): Parameters<typeof recordFailedLogin>[0] => ({
  origin: { browser: 'other', os: 'other', ip },
  failure: 'InvalidCheck',
});

beforeEach(() => {
  mockCounters.clear();
  jest.clearAllMocks();
});

describe('recordFailedLogin', () => {
  it('records five failed logins an hour from one address, and no more', async () => {
    for (let attempt = 0; attempt < 20; attempt += 1)
      await recordFailedLogin(failure('203.0.113.9'));
    await recordFailedLogin(failure('198.51.100.7'));

    expect(mockCreate).toHaveBeenCalledTimes(6);
    expect(mockCreate).toHaveBeenLastCalledWith({
      data: expect.objectContaining({
        area: 'login',
        action: 'login-failed',
        actorId: null,
        details: {
          login: {
            browser: 'other',
            os: 'other',
            network: '198.51.100.0/24',
            failure: 'InvalidCheck',
          },
        },
      }) as unknown,
    });
    const written = mockCreate.mock.lastCall?.[0] as { data: { id: string } };
    expect(mockAddress).toHaveBeenLastCalledWith({
      data: [{ auditEventId: written.data.id, ip: '198.51.100.7' }],
    });
  });

  it('records at most a hundred failed logins an hour from all addresses', async () => {
    for (let address = 0; address < 150; address += 1) {
      await recordFailedLogin(failure(`10.0.${address}.1`));
    }
    expect(mockCreate).toHaveBeenCalledTimes(100);
  });
});
