import type { Context } from '@/trpc/init';
import { createCallerFactory, createTRPCRouter } from '@/trpc/init';

jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('@/utils/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    CEVIDB_GROUP_FULL_ADMIN: [],
    CEVIDB_GROUP_EMERGENCY_CENTER: [545],
    CEVIDB_GROUP_LVZ: [],
    CEVIDB_GROUP_SAFETY_TEAM: [],
  },
}));
jest.mock('@/utils/get-locale-from-cookies', () => ({
  getLocaleFromCookies: jest.fn().mockResolvedValue('de'),
}));
jest.mock('superjson', () => ({
  __esModule: true,
  default: {
    serialize: (value: unknown): { json: unknown } => ({ json: value }),
    deserialize: (value: { json: unknown }): unknown => value.json,
  },
}));

import { listAlertChats } from '@/features/admin/api/list-alert-chats';

interface StoredMessage {
  payload: Record<string, string>;
  deletedAt?: Date;
}

interface PayloadCondition {
  payload: { path: [string]; string_contains: string; mode?: 'insensitive' };
}

interface MessageCondition {
  deletedAt?: null;
  contentVersions: { some: { OR: PayloadCondition[] } };
}

interface AlertQuery {
  where: { AND: { OR?: { messages?: { some: MessageCondition } }[] }[] };
}

/** Whether Postgres would find the message, for the conditions the search puts on one. */
const matches = (message: StoredMessage, condition: MessageCondition): boolean =>
  (condition.deletedAt === undefined || message.deletedAt === undefined) &&
  condition.contentVersions.some.OR.some(({ payload: { path, string_contains, mode } }) => {
    const text = message.payload[path[0]] ?? '';
    return mode === 'insensitive'
      ? text.toLowerCase().includes(string_contains.toLowerCase())
      : text.includes(string_contains);
  });

const createCaller = createCallerFactory(createTRPCRouter({ listAlertChats }));

/** Whether a search finds the alert that holds this one message. */
const finds = async (search: string, message: StoredMessage): Promise<boolean> => {
  const findMany = jest.fn<Promise<unknown[]>, [AlertQuery]>(() => Promise.resolve([]));
  await createCaller({
    user: { uuid: 'emergency-1', name: 'Dora Dienst', group_ids: [545] },
    prisma: { chat: { findMany } },
    locale: 'de',
  } as unknown as Context).listAlertChats({ search });
  const filters = findMany.mock.calls[0]?.[0].where.AND ?? [];
  return filters
    .flatMap((filter) => filter.OR ?? [])
    .some(({ messages }) => messages !== undefined && matches(message, messages.some));
};

describe('searching the emergency alerts', () => {
  const typed = { payload: { text: 'Wir warten beim Sanitätszelt' } };

  it.each(['Sanitätszelt', 'sanitätszelt', 'SANITÄT'])(
    'finds a typed message by "%s"',
    async (search) => {
      await expect(finds(search, typed)).resolves.toBe(true);
    },
  );

  it('finds the answer to an alert question', async () => {
    const answered = { payload: { question: 'Was ist passiert?', selectedOption: 'Unfall' } };
    await expect(finds('unfall', answered)).resolves.toBe(true);
  });

  it('finds a system message in every language', async () => {
    const closed = { payload: { de: 'abgeschlossen', en: 'completed', fr: 'terminée' } };
    for (const search of ['Abgeschlossen', 'Completed', 'Terminée']) {
      await expect(finds(search, closed)).resolves.toBe(true);
    }
  });

  it('does not find a deleted message', async () => {
    await expect(finds('Sanitätszelt', { ...typed, deletedAt: new Date() })).resolves.toBe(false);
  });

  it('does not find what every alert says', async () => {
    const question = { payload: { question: 'Was ist passiert?' } };
    const response = { payload: { message: 'Ruf die Einsatzzentrale an', phoneNumber: '144' } };
    await expect(finds('passiert', question)).resolves.toBe(false);
    await expect(finds('Ruf', response)).resolves.toBe(false);
  });
});
