import type { Context } from '@/trpc/init';
import { createCallerFactory } from '@/trpc/init';

jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('payload', () => ({ getPayload: jest.fn() }));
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
jest.mock('superjson', () => ({
  __esModule: true,
  default: {
    serialize: (value: unknown): { json: unknown } => ({ json: value }),
    deserialize: (value: { json: unknown }): unknown => value.json,
  },
}));

import { pushSwitchesRouter } from '@/features/settings/api/push-switches-router';

type Row = Record<string, unknown>;

/** the Postgres users, by id */
let rows: Map<string, Row>;
const newRow: Row = {
  pushAnnouncements: true,
  pushChats: true,
  pushForum: true,
  pushReminders: true,
  reminderLeadMinutes: 15,
};

const prisma = {
  user: {
    findUnique: ({ where }: { where: { uuid: string } }): Promise<Row | null> =>
      Promise.resolve(rows.get(where.uuid) ?? null),
    upsert: ({ where }: { where: { uuid: string } }): Promise<void> => {
      if (!rows.has(where.uuid)) rows.set(where.uuid, newRow);
      return Promise.resolve();
    },
    update: ({ where, data }: { where: { uuid: string }; data: Row }): Promise<Row> => {
      const row = { ...rows.get(where.uuid), ...data };
      rows.set(where.uuid, row);
      return Promise.resolve(row);
    },
  },
};

const createCaller = createCallerFactory(pushSwitchesRouter);
const callerAs = (uuid?: string): ReturnType<typeof createCaller> =>
  createCaller({
    user: uuid === undefined ? undefined : { uuid, name: 'Anna Muster' },
    locale: 'de',
    prisma,
  } as unknown as Context);

const allOn = { announcements: true, chats: true, forum: true, reminders: true };

describe('pushSwitchesRouter', () => {
  beforeEach(() => {
    rows = new Map([['ben', newRow]]);
  });

  it('refuses a visitor who is not logged in', async () => {
    await expect(callerAs().getPushSwitches()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await expect(
      callerAs().updatePushSwitch({ name: 'chats', enabled: false }),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });

  it('has everything on for a person who never chose, with or without a row', async () => {
    await expect(callerAs('anna').getPushSwitches()).resolves.toEqual(allOn);
    await expect(callerAs('ben').getPushSwitches()).resolves.toEqual(allOn);
  });

  it.each(['announcements', 'chats', 'forum', 'reminders'] as const)(
    'turns only %s off, for the caller alone, and on again',
    async (name) => {
      await expect(callerAs('anna').updatePushSwitch({ name, enabled: false })).resolves.toEqual({
        ...allOn,
        [name]: false,
      });
      await expect(callerAs('anna').getPushSwitches()).resolves.toEqual({
        ...allOn,
        [name]: false,
      });
      await expect(callerAs('ben').getPushSwitches()).resolves.toEqual(allOn);

      await callerAs('anna').updatePushSwitch({ name, enabled: true });
      await expect(callerAs('anna').getPushSwitches()).resolves.toEqual(allOn);
    },
  );

  it('keeps the chosen times when reminders are turned off', async () => {
    rows.set('anna', { ...newRow, reminderLeadMinutes: 5 });

    await callerAs('anna').updatePushSwitch({ name: 'reminders', enabled: false });

    expect(rows.get('anna')).toMatchObject({ pushReminders: false, reminderLeadMinutes: 5 });
  });

  it('knows no switch for emergencies', async () => {
    await expect(
      callerAs('anna').updatePushSwitch({ name: 'emergency' as 'chats', enabled: false }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });
});
