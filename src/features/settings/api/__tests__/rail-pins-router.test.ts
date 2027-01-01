import type { Context } from '@/trpc/init';
import { createCallerFactory } from '@/trpc/init';

jest.mock('@/lib/prisma/client', () => ({ Prisma: { DbNull: 'DbNull' } }));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));
jest.mock('@/utils/auth', () => ({ auth: jest.fn() }));
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { APP_HOST_URL: 'https://app.test' },
}));
jest.mock('@/utils/get-locale-from-cookies', () => ({
  getLocaleFromCookies: jest.fn().mockResolvedValue('de'),
}));
jest.mock('@/utils/server-logger', () => ({
  createLogger: (): unknown => ({ debug: jest.fn(), info: jest.fn(), warn: jest.fn() }),
}));
/** group 113 stands for the Einsatzzentrale, which reads the alerts */
const ALERT_READER_GROUP = 113;
jest.mock('@/lib/chat-admin-access', () => ({
  canReadAlerts: (user: { group_ids?: number[] }): boolean =>
    user.group_ids?.includes(113) === true,
}));
jest.mock('superjson', () => ({
  __esModule: true,
  default: {
    serialize: (value: unknown): { json: unknown } => ({ json: value }),
    deserialize: (value: { json: unknown }): unknown => value.json,
  },
}));

import { railPinsRouter } from '@/features/settings/api/rail-pins-router';

const createCaller = createCallerFactory(railPinsRouter);

const prisma = {
  user: { upsert: jest.fn(), update: jest.fn(), findUnique: jest.fn() },
};

const callerAs = (uuid?: string, groupIds: number[] = []): ReturnType<typeof createCaller> =>
  createCaller({
    user: uuid === undefined ? undefined : { uuid, name: 'Nora Beispiel', group_ids: groupIds },
    locale: 'de',
    prisma,
  } as unknown as Context);

describe('railPinsRouter', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prisma.user.update.mockResolvedValue({});
  });

  it('refuses a visitor who is not logged in', async () => {
    const guest = callerAs();
    await expect(guest.getRailPins()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await expect(guest.updateRailPins({ pins: ['settings'] })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('returns no choice for a user who never chose, so the client pins the default', async () => {
    prisma.user.findUnique.mockResolvedValue({ railPins: null });
    await expect(callerAs('nora').getRailPins()).resolves.toEqual({ pins: null });

    prisma.user.findUnique.mockResolvedValue(null);
    await expect(callerAs('nora').getRailPins()).resolves.toEqual({ pins: null });
  });

  it('stores the choice of the calling user, without ids this release does not offer', async () => {
    const result = await callerAs('nora').updateRailPins({
      pins: ['settings', 'forum', 'settings', 'qr'],
    });

    expect(result).toEqual({ pins: ['settings', 'qr'] });
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { uuid: 'nora' },
      data: { railPins: ['settings', 'qr'] },
    });
  });

  it('stores the default as none, and the default depends on reading the alerts', async () => {
    // nothing pinned is the default of somebody who does not read the alerts
    await expect(callerAs('nora').updateRailPins({ pins: [] })).resolves.toEqual({ pins: null });
    expect(prisma.user.update).toHaveBeenLastCalledWith({
      where: { uuid: 'nora' },
      data: { railPins: 'DbNull' },
    });

    // for the Einsatzzentrale the default is its screen, so unpinning it is a choice
    const reader = callerAs('nora', [ALERT_READER_GROUP]);
    await expect(reader.updateRailPins({ pins: ['einsatzzentrale'] })).resolves.toEqual({
      pins: null,
    });
    await expect(reader.updateRailPins({ pins: [] })).resolves.toEqual({ pins: [] });
    expect(prisma.user.update).toHaveBeenLastCalledWith({
      where: { uuid: 'nora' },
      data: { railPins: [] },
    });
  });

  it('refuses a list longer than any real choice', async () => {
    await expect(
      callerAs('nora').updateRailPins({ pins: Array.from({ length: 11 }, () => 'qr') }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });
});
