import type { Context } from '@/trpc/init';
import { createCallerFactory } from '@/trpc/init';

// The day-boundary cases below only tell a Zurich day from the server's day when the server runs
// in UTC, as the containers and CI do. Jest hands the suite a copy of `process.env`, so the
// timezone cannot be pinned from in here; run `TZ=UTC jest ...` to see them fail locally.

jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('payload', () => ({ getPayload: jest.fn() }));
jest.mock('@/features/payload-cms/api/cached-globals', () => ({
  getAlertSettingsCached: jest.fn(),
}));
jest.mock('@/utils/auth', () => ({ auth: jest.fn() }));
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    CEVIDB_GROUP_FULL_ADMIN: [541],
    CEVIDB_GROUP_EMERGENCY_CENTER: [113],
    CEVIDB_GROUP_LVZ: [],
    CEVIDB_GROUP_SAFETY_TEAM: [],
  },
}));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));
jest.mock('@/lib/db/redis', () => ({ redis: { eval: jest.fn().mockResolvedValue(1) } }));
// The push and the realtime events are what the piket notices, so they are what gets observed.
const mockPublish = jest.fn((): Promise<void> => Promise.resolve());
const mockSendNotification = jest.fn((): Promise<void> => Promise.resolve());
const mockGetActivePiketMembers = jest.fn();
jest.mock('@/lib/db/chat-pubsub', () => ({
  chatPubSub: { publish: (...args: unknown[]): unknown => mockPublish(...(args as [])) },
}));
jest.mock('@/lib/push/send-notification', () => ({
  sendNotification: (...args: unknown[]): unknown => mockSendNotification(...(args as [])),
}));
jest.mock('@/features/chat/api/utils/piket-service', () => ({
  getActivePiketMembers: (): unknown => mockGetActivePiketMembers(),
}));
jest.mock('@/utils/get-locale-from-cookies', () => ({
  getLocaleFromCookies: jest.fn().mockResolvedValue('de'),
}));
// conveniat27 serves all three languages, konekta only German and French.
const mockEnabledLocales = ['de', 'fr', 'en'];
jest.mock('@/features/payload-cms/payload-cms/locales', () => ({
  ...jest.requireActual<object>('@/features/payload-cms/payload-cms/locales'),
  // read when called: the mock factory runs before the constant above is initialised
  get enabledLocales(): string[] {
    return mockEnabledLocales;
  },
}));

// `superjson` ships untranspiled ESM and is only the wire transformer; a direct caller never
// serializes anything, so a stub keeps this suite out of the ESM transform allowlist.
jest.mock('superjson', () => ({
  __esModule: true,
  default: {
    serialize: (value: unknown): { json: unknown } => ({ json: value }),
    deserialize: (value: { json: unknown }): unknown => value.json,
  },
}));

import { emergencyRouter } from '@/features/emergency/api/emergency-router';
import { isDeepStrictEqual } from 'node:util';
import { getPayload } from 'payload';

const createCaller = createCallerFactory(emergencyRouter);

const reporter = {
  uuid: 'reporter-1',
  name: 'Anna Muster',
  nickname: 'Fuchs',
  email: 'anna@example.test',
  group_ids: [],
};

interface StoredChat {
  uuid: string;
  name: string;
  caseNumber: string;
  createdAt: Date;
}

/** The parts of a query for the alarm someone raised that say whose it is. */
interface OwnAlertFilter {
  chatId: string;
  type: string;
  contentVersions?: { some: { AND: { payload: { path: string[]; equals: string } }[] } };
}

/** The parts of the insert that say who is in the chat and what it says. */
interface CreatedChat {
  uuid?: string;
  name: string;
  caseNumber: string;
  capabilities: string[];
  chatMemberships: { create: { user: { connect: { uuid: string } } }[] };
  messages: { create: { type: string; contentVersions: { create: { payload: unknown } } }[] };
}

/** The parts of a Prisma `where` on chats that a count of the day's cases can reasonably use. */
interface ChatFilter {
  caseNumber?: { startsWith?: string };
  createdAt?: { gte?: Date; lt?: Date };
}

const matches = (chat: StoredChat, where: ChatFilter): boolean =>
  (where.caseNumber?.startsWith === undefined ||
    chat.caseNumber.startsWith(where.caseNumber.startsWith)) &&
  (where.createdAt?.gte === undefined || chat.createdAt >= where.createdAt.gte) &&
  (where.createdAt?.lt === undefined || chat.createdAt < where.createdAt.lt);

/**
 * Stands in for Postgres: a table of emergency chats, a transaction that either commits or fails,
 * and a log of the statements in the order they reached the database.
 */
const createDatabase = (): {
  chats: StoredChat[];
  statements: string[];
  createdWith: CreatedChat | undefined;
  failCommit: boolean;
  failReadBack: boolean;
  prisma: unknown;
} => {
  const database = {
    chats: [] as StoredChat[],
    statements: [] as string[],
    createdWith: undefined as CreatedChat | undefined,
    failCommit: false,
    failReadBack: false,
    prisma: undefined as unknown,
  };

  const tx = {
    $executeRaw: jest.fn((strings: TemplateStringsArray, ...values: unknown[]) => {
      database.statements.push(`${strings.join('?')} [${values.join(', ')}]`);
      return Promise.resolve(1);
    }),
    user: {
      upsert: jest.fn().mockResolvedValue({}),
      findMany: jest.fn(({ where }: { where: { uuid: { in: string[] } } }) =>
        Promise.resolve(
          where.uuid.in.flatMap((uuid) =>
            uuid in storedLocales ? [{ uuid, locale: storedLocales[uuid] }] : [],
          ),
        ),
      ),
    },
    chat: {
      findFirst: jest.fn(({ where }: { where: { uuid: string } }) =>
        Promise.resolve(database.chats.find((chat) => chat.uuid === where.uuid) ?? null),
      ),
      count: jest.fn(({ where }: { where: ChatFilter }) => {
        database.statements.push('count');
        return Promise.resolve(database.chats.filter((chat) => matches(chat, where)).length);
      }),
      create: jest.fn(({ data }: { data: CreatedChat }) => {
        database.createdWith = data;
        database.statements.push('insert chat');
        const chat = {
          uuid: data.uuid ?? `chat-${database.chats.length + 1}`,
          name: data.name,
          caseNumber: data.caseNumber,
          createdAt: new Date(),
        };
        database.chats.push(chat);
        return Promise.resolve(chat);
      }),
    },
    message: {
      findFirst: jest.fn(({ where }: { where: OwnAlertFilter }) => {
        const stored = (database.createdWith?.messages.create ?? []).find(
          ({ type, contentVersions }) =>
            type === where.type &&
            (where.contentVersions?.some.AND ?? []).every(
              ({ payload }) =>
                (contentVersions.create.payload as Record<string, unknown>)[
                  payload.path[0] ?? ''
                ] === payload.equals,
            ),
        );
        return Promise.resolve(stored ?? null);
      }),
      create: jest.fn(({ data }: { data: CreatedChat['messages']['create'][number] }) => {
        database.createdWith?.messages.create.push(data);
        return Promise.resolve({ uuid: 'location-1', createdAt: new Date(0), type: data.type });
      }),
      findMany: jest.fn(() => {
        if (database.failReadBack) return Promise.reject(new Error('connection reset'));
        return Promise.resolve([
          {
            uuid: 'message-1',
            createdAt: new Date(0),
            senderId: undefined,
            type: 'SYSTEM_MSG',
            contentVersions: [{ payload: {} }],
          },
        ]);
      }),
    },
  };

  database.prisma = {
    $transaction: async <T>(run: (client: typeof tx) => Promise<T>): Promise<T> => {
      const chatsBefore = [...database.chats];
      const result = await run(tx);
      if (database.failCommit) {
        database.chats = chatsBefore;
        throw new Error('could not serialize access');
      }
      return result;
    },
  };

  return database;
};

let database: ReturnType<typeof createDatabase>;

/** The people in the `users` collection, each with the Cevi.DB groups they are in. */
let people: { id: string; fullName: string; groupIds: number[] }[];
let failUserLookup: boolean;
let alertSettings: object;
/** The language each person last chose a reminder in; someone missing has no user row. */
let storedLocales: Record<string, string | null>;

const findUsers = ({
  where,
}: {
  where: { 'groups.id': { in: number[] } };
}): Promise<{ docs: { id: string; fullName: string }[] }> => {
  if (failUserLookup) return Promise.reject(new Error('connection reset'));
  const wanted = where['groups.id'].in;
  return Promise.resolve({
    docs: people.filter((person) => person.groupIds.some((id) => wanted.includes(id))),
  });
};

const callAs = (user: object = reporter, locale = 'de'): ReturnType<typeof createCaller> =>
  createCaller({ user, locale, prisma: database.prisma } as unknown as Context);

const raiseAlert = async (locale = 'de'): Promise<{ chatId: string }> =>
  await callAs(reporter, locale).newAlert({});

const chatMemberIds = (): string[] =>
  database.createdWith?.chatMemberships.create.map(({ user }) => user.connect.uuid) ?? [];

/** What every message of the chat holds. */
const payloads = (): unknown[] =>
  database.createdWith?.messages.create.map((message) => message.contentVersions.create.payload) ??
  [];

/** The lines of the chat that are plain text, which are those about who was alerted. */
const chatLines = (): unknown[] => payloads().filter((payload) => typeof payload === 'string');

type PushCall = [message: string, recipientIds: string[], chatId: string, ...rest: unknown[]];

const pushes = (): PushCall[] => mockSendNotification.mock.calls as unknown as PushCall[];

const isForReporter = ([, recipientIds]: PushCall): boolean => recipientIds.includes('reporter-1');

/** Everyone who was alerted by push, which leaves out the confirmation to the reporter. */
const pushedIds = (): string[] =>
  pushes()
    .filter((push) => !isForReporter(push))
    .flatMap(([, recipientIds]) => recipientIds);

const caseNumbers = (): string[] => database.chats.map((chat) => chat.caseNumber);

describe('emergencyRouter.newAlert', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    jest.setSystemTime(new Date('2026-07-28T10:00:00Z'));

    database = createDatabase();
    (getPayload as jest.Mock).mockResolvedValue({
      findGlobal: jest.fn(() => Promise.resolve(alertSettings)),
      find: jest.fn(findUsers),
    });
    people = [
      { id: 'center-1', fullName: 'Zentrale Eins', groupIds: [113] },
      { id: 'center-2', fullName: 'Zentrale Zwei', groupIds: [113, 7] },
      { id: 'admin-1', fullName: 'Admin Eins', groupIds: [541] },
      { id: 'participant-1', fullName: 'Kind Eins', groupIds: [7] },
    ];
    failUserLookup = false;
    alertSettings = { questions: [] };
    storedLocales = { 'piket-1': 'de' };
    mockEnabledLocales.splice(0, mockEnabledLocales.length, 'de', 'fr', 'en');
    mockGetActivePiketMembers.mockResolvedValue([{ id: 'piket-1', name: 'Erika Beispiel' }]);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('the case number', () => {
    it('translates the chat for everybody in it', async () => {
      await raiseAlert();
      expect(database.createdWith?.capabilities).toContain('LIVE_TRANSLATION');
    });

    it('numbers the alerts of one day consecutively', async () => {
      await raiseAlert();
      await raiseAlert();
      await raiseAlert();

      expect(caseNumbers()).toEqual(['2026-07-28-001', '2026-07-28-002', '2026-07-28-003']);
    });

    it('starts again at 001 on the next day', async () => {
      await raiseAlert();
      jest.setSystemTime(new Date('2026-07-29T10:00:00Z'));
      await raiseAlert();

      expect(caseNumbers()).toEqual(['2026-07-28-001', '2026-07-29-001']);
    });

    it('takes the Swiss date for an alert shortly after midnight in summer', async () => {
      // 00:30 in Zurich, still 22:30 of the day before in UTC
      jest.setSystemTime(new Date('2026-07-27T22:30:00Z'));

      await raiseAlert();

      expect(caseNumbers()).toEqual(['2026-07-28-001']);
    });

    it('takes the Swiss date for an alert shortly after midnight in winter', async () => {
      // 00:30 in Zurich, still 23:30 of the day before in UTC
      jest.setSystemTime(new Date('2026-01-15T23:30:00Z'));

      await raiseAlert();

      expect(caseNumbers()).toEqual(['2026-01-16-001']);
    });

    it('counts the alerts raised in the first hours of a Swiss day towards that day', async () => {
      jest.setSystemTime(new Date('2026-07-27T23:00:00Z')); // 01:00 in Zurich
      await raiseAlert();
      jest.setSystemTime(new Date('2026-07-28T10:00:00Z'));
      await raiseAlert();

      expect(caseNumbers()).toEqual(['2026-07-28-001', '2026-07-28-002']);
    });

    it('locks the day before counting its cases', async () => {
      await raiseAlert();

      const lock = database.statements.findIndex((statement) =>
        statement.includes('pg_advisory_xact_lock'),
      );
      expect(lock).toBeGreaterThanOrEqual(0);
      expect(database.statements[lock]).toContain('emergency-case:2026-07-28');
      expect(lock).toBeLessThan(database.statements.indexOf('count'));
    });

    it('holds nothing in Postgres while MongoDB is slow to answer', async () => {
      const openTransaction = jest.spyOn(
        database.prisma as { $transaction: () => Promise<unknown> },
        '$transaction',
      );
      const settings = Promise.withResolvers<object>();
      const findGlobal = jest.fn(() => settings.promise);
      (getPayload as jest.Mock).mockResolvedValue({ findGlobal, find: jest.fn(findUsers) });

      const raised = raiseAlert();
      while (findGlobal.mock.calls.length === 0) await new Promise(setImmediate);
      expect(openTransaction).not.toHaveBeenCalled();

      settings.resolve(alertSettings);
      await raised;
      expect(openTransaction).toHaveBeenCalledTimes(1);
      expect(caseNumbers()).toEqual(['2026-07-28-001']);
    });
  });

  it('opens one case and alerts once when the phone sends the same alarm again', async () => {
    const alertId = '0b8f8b0e-3c39-4d5e-9d0a-1f2e3d4c5b6a';
    const first = await callAs().newAlert({ alertId });
    const second = await callAs().newAlert({ alertId });

    expect(first.chatId).toBe(alertId);
    expect(second).toEqual(first);
    expect(database.chats).toHaveLength(1);
    expect(pushedIds()).toEqual(['piket-1']);
    expect(pushes().filter((push) => isForReporter(push))).toHaveLength(1);
  });

  describe('confirming the alarm to whoever raised it', () => {
    it('tells them to call and leads to the chat, in the language of their app, without the siren', async () => {
      const { chatId } = await raiseAlert('fr');

      expect(pushes().filter((push) => isForReporter(push))).toEqual([
        [
          'Appelle maintenant la centrale d’intervention.',
          ['reporter-1'],
          chatId,
          undefined,
          { kind: 'EMERGENCY', offSwitch: 'none', title: 'Alerte déclenchée', delaySeconds: 5 },
        ],
      ]);
    });

    it('raises the alarm even when the confirmation cannot be sent', async () => {
      mockSendNotification.mockRejectedValue(new Error('connection reset'));

      await expect(raiseAlert()).resolves.toMatchObject({ chatId: 'chat-1' });
      mockSendNotification.mockResolvedValue();
    });
  });

  describe('the location that comes after the alarm', () => {
    const alertId = '0b8f8b0e-3c39-4d5e-9d0a-1f2e3d4c5b6a';
    const location = { coords: { latitude: 47.35, longitude: 8.72 }, timestamp: 0 };
    const stored = { location: { latitude: 47.35, longitude: 8.72 } };

    it('is added to the chat once, and shows there at once', async () => {
      await callAs().newAlert({ alertId });
      mockPublish.mockClear();
      await callAs().addAlertLocation({ chatId: alertId, location });
      await callAs().addAlertLocation({ chatId: alertId, location });

      expect(payloads().filter((payload) => isDeepStrictEqual(payload, stored))).toHaveLength(1);
      expect(mockPublish).toHaveBeenCalledTimes(1);
      expect(mockPublish).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'new_message',
          chatId: alertId,
          message: expect.objectContaining({ messagePayload: stored }) as unknown,
        }),
      );
    });

    it('is refused from anybody but the person who raised the alarm', async () => {
      await callAs().newAlert({ alertId });

      await expect(
        callAs({ ...reporter, uuid: 'piket-1' }).addAlertLocation({ chatId: alertId, location }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
      expect(payloads()).not.toContainEqual(stored);
    });
  });

  describe('what the chat says first', () => {
    const questions = [
      { id: 'q1', question: 'Was ist passiert?', options: [{ id: 'o1', option: 'Feuer' }] },
    ];
    const reply = {
      finalResponseMessage: 'Ruf jetzt an:',
      emergencyPhoneNumber: '+41 44 000 00 00',
    };
    const callMessage = { message: 'Ruf jetzt an:', phoneNumber: '+41 44 000 00 00' };

    it('shows the number to call, and asks nothing', async () => {
      alertSettings = { ...reply, questions, askQuestionsAfterAlert: false };
      await raiseAlert();

      expect(payloads()).toContainEqual(callMessage);
      expect(payloads()).not.toContainEqual(expect.objectContaining({ questionRefId: 'q1' }));
    });

    it('asks the first question when the questions are switched on', async () => {
      alertSettings = { ...reply, questions, askQuestionsAfterAlert: true };
      await raiseAlert();

      expect(payloads()).toContainEqual(expect.objectContaining({ questionRefId: 'q1' }));
      expect(payloads()).not.toContainEqual(callMessage);
    });

    it('shows the number when the questions are switched on but there are none', async () => {
      alertSettings = { ...reply, questions: [], askQuestionsAfterAlert: true };
      await raiseAlert();

      expect(payloads()).toContainEqual(callMessage);
    });
  });

  describe('telling the piket', () => {
    it('pushes the alert and publishes the chat once the transaction has committed', async () => {
      const { chatId } = await raiseAlert();

      expect(mockSendNotification).toHaveBeenCalledWith(
        'Notfall von Anna Muster! (2026-07-28-001)',
        ['piket-1'],
        chatId,
        undefined,
        expect.objectContaining({ notificationType: 'emergency' }),
      );
      expect(mockPublish).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'new_message', chatId }),
      );
      expect(mockPublish).toHaveBeenCalledWith(
        'piket-1',
        expect.objectContaining({ type: 'new_chat', chatId }),
      );
    });

    it('pushes to each piket member in their own language, not the reporter’s', async () => {
      mockGetActivePiketMembers.mockResolvedValue([
        { id: 'piket-de', name: 'Erika Beispiel' },
        { id: 'piket-en', name: 'Max Muster' },
        { id: 'piket-unset', name: 'Lea Test' },
        { id: 'piket-new', name: 'Tim Neu' },
      ]);
      storedLocales = { 'piket-de': 'de', 'piket-en': 'en', 'piket-unset': null };

      const { chatId } = await raiseAlert('fr');

      expect(pushes().filter((push) => !isForReporter(push))).toHaveLength(2);
      expect(mockSendNotification).toHaveBeenCalledWith(
        'Notfall von Anna Muster! (2026-07-28-001)',
        ['piket-de', 'piket-unset', 'piket-new'],
        chatId,
        undefined,
        expect.objectContaining({ chatName: 'Notfall von Anna Muster' }),
      );
      expect(mockSendNotification).toHaveBeenCalledWith(
        'Emergency from Anna Muster! (2026-07-28-001)',
        ['piket-en'],
        chatId,
        undefined,
        expect.objectContaining({ chatName: 'Emergency from Anna Muster' }),
      );
    });

    it('pushes German to someone who chose English where English is not served', async () => {
      mockEnabledLocales.splice(0, mockEnabledLocales.length, 'de', 'fr');
      mockGetActivePiketMembers.mockResolvedValue([
        { id: 'piket-en', name: 'Max Muster' },
        { id: 'piket-fr', name: 'Luc Exemple' },
      ]);
      storedLocales = { 'piket-en': 'en', 'piket-fr': 'fr' };

      await raiseAlert();

      expect(mockSendNotification).toHaveBeenCalledWith(
        'Notfall von Anna Muster! (2026-07-28-001)',
        ['piket-en'],
        expect.any(String),
        undefined,
        expect.objectContaining({ notificationType: 'emergency' }),
      );
      expect(mockSendNotification).toHaveBeenCalledWith(
        'Urgence de Anna Muster! (2026-07-28-001)',
        ['piket-fr'],
        expect.any(String),
        undefined,
        expect.objectContaining({ notificationType: 'emergency' }),
      );
    });

    it('stays silent when the commit fails', async () => {
      database.failCommit = true;

      await expect(raiseAlert()).rejects.toThrow();

      expect(database.chats).toEqual([]);
      expect(mockSendNotification).not.toHaveBeenCalled();
      expect(mockPublish).not.toHaveBeenCalled();
    });

    it('stays silent when a statement after the insert fails', async () => {
      database.failReadBack = true;

      await expect(raiseAlert()).rejects.toThrow();

      expect(database.statements).toContain('insert chat');
      expect(mockSendNotification).not.toHaveBeenCalled();
      expect(mockPublish).not.toHaveBeenCalled();
    });
  });

  describe('with nobody on emergency piket', () => {
    it('leaves the Einsatzzentrale alone while somebody is on piket', async () => {
      await raiseAlert();

      expect(pushedIds()).toEqual(['piket-1']);
      expect(chatMemberIds()).toEqual(['reporter-1', 'piket-1']);
      expect(chatLines()).toEqual(['Erika Beispiel wurde automatisch hinzugefügt (Piket-Dienst)']);
    });

    it('alerts the whole Einsatzzentrale and says so in one line', async () => {
      mockGetActivePiketMembers.mockResolvedValue([]);

      await raiseAlert();

      expect(pushedIds()).toEqual(['center-1', 'center-2']);
      expect(mockSendNotification).toHaveBeenCalledWith(
        expect.any(String),
        expect.anything(),
        'chat-1',
        undefined,
        expect.objectContaining({ notificationType: 'emergency' }),
      );
      expect(chatMemberIds()).toEqual(['reporter-1', 'center-1', 'center-2']);
      expect(chatLines()).toEqual(['Die Einsatzzentrale wurde alarmiert (2 Personen)']);
    });

    it('alerts the Einsatzzentrale when the reporter is the only one on piket', async () => {
      mockGetActivePiketMembers.mockResolvedValue([{ id: 'reporter-1', name: 'Anna Muster' }]);

      await raiseAlert();

      expect(pushedIds()).toEqual(['center-1', 'center-2']);
    });

    it('alerts the Einsatzzentrale when the piket cannot be read', async () => {
      mockGetActivePiketMembers.mockRejectedValue(new Error('connection reset'));

      await raiseAlert();

      expect(pushedIds()).toEqual(['center-1', 'center-2']);
    });

    it('leaves the full admins alone when nobody is in the Einsatzzentrale but the reporter', async () => {
      mockGetActivePiketMembers.mockResolvedValue([]);
      people = [
        { id: 'reporter-1', fullName: 'Anna Muster', groupIds: [113] },
        { id: 'admin-1', fullName: 'Admin Eins', groupIds: [541] },
      ];

      await raiseAlert();

      expect(database.chats).toHaveLength(1);
      expect(chatMemberIds()).toEqual(['reporter-1']);
      expect(pushedIds()).toEqual([]);
      expect(chatLines()).toEqual([]);
    });

    it('still opens the chat when nobody at all can be looked up', async () => {
      mockGetActivePiketMembers.mockRejectedValue(new Error('connection reset'));
      failUserLookup = true;

      await raiseAlert();

      expect(database.chats).toHaveLength(1);
      expect(chatMemberIds()).toEqual(['reporter-1']);
      expect(pushedIds()).toEqual([]);
    });
  });
});
