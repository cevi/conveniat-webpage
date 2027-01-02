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

import { languageRouter } from '@/features/settings/api/language-router';

/** the stored language of the Postgres users, by id */
let stored: Map<string, string | null>;

const prisma = {
  user: {
    upsert: ({ where }: { where: { uuid: string } }): Promise<void> => {
      if (!stored.has(where.uuid)) stored.set(where.uuid, null);
      return Promise.resolve();
    },
    updateMany: ({
      where,
      data,
    }: {
      where: { uuid: string; locale?: null };
      data: { locale: string };
    }): Promise<void> => {
      const matches = !('locale' in where) || stored.get(where.uuid) === where.locale;
      if (stored.has(where.uuid) && matches) stored.set(where.uuid, data.locale);
      return Promise.resolve();
    },
  },
};

const createCaller = createCallerFactory(languageRouter);
const callerAs = (uuid?: string): ReturnType<typeof createCaller> =>
  createCaller({
    user: uuid === undefined ? undefined : { uuid, name: 'Anna Muster' },
    locale: 'de',
    prisma,
  } as unknown as Context);

describe('languageRouter', () => {
  beforeEach(() => {
    stored = new Map([['ben', 'de']]);
  });

  it('refuses a visitor who is not logged in', async () => {
    await expect(callerAs().updateLanguage({ locale: 'fr', isChosen: true })).rejects.toMatchObject(
      { code: 'UNAUTHORIZED' },
    );
  });

  it('stores the language of the app for an account without one', async () => {
    await callerAs('anna').updateLanguage({ locale: 'fr', isChosen: false });

    expect(stored.get('anna')).toBe('fr');
    expect(stored.get('ben')).toBe('de');
  });

  it('keeps the stored language when a second phone merely shows another one', async () => {
    await callerAs('ben').updateLanguage({ locale: 'en', isChosen: false });

    expect(stored.get('ben')).toBe('de');
  });

  it('replaces the stored language with one the user picked', async () => {
    await callerAs('ben').updateLanguage({ locale: 'fr', isChosen: true });

    expect(stored.get('ben')).toBe('fr');
  });

  it('refuses a language the app does not have', async () => {
    await expect(
      callerAs('ben').updateLanguage({ locale: 'it' as 'de', isChosen: true }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });
});
