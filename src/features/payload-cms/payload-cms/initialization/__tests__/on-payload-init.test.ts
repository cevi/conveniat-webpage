import { environmentVariables } from '@/config/environment-variables';
import { onPayloadInit } from '@/features/payload-cms/payload-cms/initialization';
import { hasPayloadInitFailed } from '@/features/payload-cms/payload-cms/initialization/init-state';
import { seedDatabase } from '@/features/payload-cms/payload-cms/initialization/seeding';
import { execSync } from 'node:child_process';
import fs from 'node:fs/promises';
import type { Payload } from 'payload';

jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { NODE_ENV: 'production' },
}));
jest.mock('@/features/payload-cms/payload-cms/initialization/deleting', () => ({}));
jest.mock('@/features/payload-cms/payload-cms/initialization/ensure-indexes', () => ({
  ensureIndexes: jest.fn().mockResolvedValue(void 0),
}));
jest.mock('@/features/payload-cms/payload-cms/initialization/migrate-form-files', () => ({}));
jest.mock(
  '@/features/payload-cms/payload-cms/initialization/refresh-admin-panel-access',
  () => ({}),
);
jest.mock('@/features/payload-cms/payload-cms/initialization/seeding', () => ({
  seedDatabase: jest.fn().mockResolvedValue(void 0),
}));
jest.mock('@/features/payload-cms/payload-cms/tasks/active-job-tracking', () => ({
  announceRunningJobsWith: jest.fn(),
  getRunningJobIds: (): string[] => [],
}));
const queryRaw = jest.fn();
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: { $queryRaw: (...arguments_: unknown[]): unknown => queryRaw(...arguments_) },
}));
jest.mock('@/lib/s3', () => ({}));
jest.mock('@/utils/tracing-helpers', () => ({
  withSpan: (_name: string, run: () => Promise<unknown>): Promise<unknown> => run(),
}));
jest.mock('node:child_process', () => ({ execSync: jest.fn() }));
jest.mock('node:fs/promises', () => ({
  __esModule: true,
  default: {
    open: jest.fn().mockResolvedValue({ write: jest.fn(), close: jest.fn() }),
    rm: jest.fn().mockResolvedValue(void 0),
    writeFile: jest.fn().mockResolvedValue(void 0),
    readFile: jest.fn(),
  },
}));

const mockedEnvironment = environmentVariables as { NODE_ENV: string };

const payloadWith = (count: jest.Mock): Payload =>
  ({
    count,
    find: jest.fn().mockResolvedValue({ docs: [] }),
    create: jest.fn().mockResolvedValue({ id: 'worker' }),
    update: jest.fn().mockResolvedValue({ id: 'worker' }),
    delete: jest.fn().mockResolvedValue({}),
    config: { jobs: { autoRun: [] } },
    logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
  }) as unknown as Payload;

const initializationCompleted = (): boolean =>
  (globalThis as { __payloadInitCompleted__?: boolean }).__payloadInitCompleted__ === true;

describe('onPayloadInit', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (globalThis as { __payloadInitCompleted__?: boolean }).__payloadInitCompleted__ = false;
    (globalThis as { __payloadInitFailed__?: boolean }).__payloadInitFailed__ = false;
    mockedEnvironment.NODE_ENV = 'production';
  });

  it('leaves the databases alone when it cannot tell whether they are seeded', async () => {
    queryRaw.mockRejectedValue(new Error('relation "User" does not exist'));

    await onPayloadInit(payloadWith(jest.fn().mockRejectedValue(new Error('mongo unreachable'))));

    expect(execSync).not.toHaveBeenCalled();
    expect(seedDatabase).not.toHaveBeenCalled();
    expect(fs.rm).not.toHaveBeenCalled();
    expect(initializationCompleted()).toBe(false);
    // Payload does not call it again, so `/status` has to get the process replaced
    expect(hasPayloadInitFailed()).toBe(true);
  });

  it('does not push the Prisma schema outside development, even with the tables missing', async () => {
    queryRaw.mockRejectedValue(new Error('relation "User" does not exist'));

    await onPayloadInit(payloadWith(jest.fn().mockResolvedValue({ totalDocs: 0 })));

    expect(execSync).not.toHaveBeenCalled();
    expect(initializationCompleted()).toBe(true);
  });

  it('creates the missing Prisma tables in development from the migrations', async () => {
    mockedEnvironment.NODE_ENV = 'development';
    queryRaw.mockRejectedValue(new Error('relation "User" does not exist'));

    await onPayloadInit(payloadWith(jest.fn().mockResolvedValue({ totalDocs: 0 })));

    expect(execSync).toHaveBeenCalledWith('npx prisma migrate deploy', { stdio: 'inherit' });
    expect(seedDatabase).toHaveBeenCalled();
  });

  it('does not report a complete database when the seed stopped halfway', async () => {
    jest.mocked(seedDatabase).mockRejectedValueOnce(new Error('the main menu is invalid'));
    const payload = payloadWith(jest.fn().mockResolvedValue({ totalDocs: 0 }));

    await onPayloadInit(payload);

    expect(payload.logger.error).toHaveBeenLastCalledWith(expect.stringContaining('INCOMPLETE'));
    expect(payload.logger.info).not.toHaveBeenCalledWith(expect.stringContaining('complete'));
    // the app still runs on what is there
    expect(initializationCompleted()).toBe(true);
  });
});
