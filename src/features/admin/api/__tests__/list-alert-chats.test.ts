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

const createCaller = createCallerFactory(createTRPCRouter({ listAlertChats }));
type AlertList = Awaited<ReturnType<ReturnType<typeof createCaller>['listAlertChats']>>;

const ALERT = 'alert-1';
const RAISED_AT = new Date('2027-07-28T17:14:00Z');

interface StoredMessage {
  uuid: string;
  chatId: string;
  seq: number;
  type: string;
  senderId: string | null;
  createdAt: Date;
  deletedAt: Date | null;
  contentVersions: { payload: unknown }[];
  messageEvents: { type: string }[];
}

const message = (seq: number, type: string, payload: unknown): StoredMessage => ({
  uuid: `message-${seq}`,
  chatId: ALERT,
  seq,
  type,
  senderId: type === 'TEXT_MSG' ? 'participant-1' : null,
  createdAt: new Date(RAISED_AT.getTime() + seq * 1000),
  deletedAt: null,
  contentVersions: [{ payload }],
  messageEvents: [{ type: 'STORED' }],
});

/** What an alert starts with, before anybody writes. */
const opening = [
  message(1, 'SYSTEM_MSG', { system_msg_type: 'emergency_alert', userName: 'Anna Muster' }),
  message(2, 'LOCATION_MSG', { location: { latitude: 46.5, longitude: 8.3 } }),
  message(3, 'ALERT_QUESTION', { question: 'Was ist passiert?', selectedOption: 'Unfall' }),
];

/** One alert with `messages`, and every message row the list read of it. */
const listOf = async (
  messages: StoredMessage[],
  lastMessageSeq: number,
): Promise<{ chats: AlertList; rowsRead: StoredMessage[] }> => {
  const rowsRead: StoredMessage[] = [];
  const read = (rows: StoredMessage[]): StoredMessage[] => {
    rowsRead.push(...rows);
    return rows;
  };
  const prisma = {
    chat: {
      findMany: (): Promise<unknown[]> =>
        Promise.resolve([
          {
            uuid: ALERT,
            name: 'Notfall von Anna Muster',
            description: null,
            status: 'OPEN',
            type: 'EMERGENCY',
            caseNumber: null,
            archivedAt: null,
            adminReadAt: null,
            createdAt: RAISED_AT,
            lastUpdate: RAISED_AT,
            lastMessageSeq,
          },
        ]),
    },
    message: {
      findMany: ({
        where,
      }: {
        where: { OR?: { seq: number }[]; type?: { in: string[] } };
      }): Promise<StoredMessage[]> =>
        Promise.resolve(
          read(
            messages.filter(
              ({ seq, type }) =>
                (where.OR?.some((condition) => condition.seq === seq) ?? true) &&
                (where.type?.in.includes(type) ?? true),
            ),
          ),
        ),
      findFirst: (): Promise<StoredMessage | null> =>
        Promise.resolve(read(messages.slice(-1))[0] ?? null),
      groupBy: ({ where }: { where: { messageEvents?: unknown } }): Promise<unknown[]> =>
        Promise.resolve([
          {
            chatId: ALERT,
            _count: { _all: where.messageEvents === undefined ? messages.length : 2 },
          },
        ]),
    },
  };
  const caller = createCaller({
    user: { uuid: 'emergency-1', name: 'Dora Dienst', group_ids: [545] },
    prisma,
    locale: 'de',
  } as unknown as Context);
  return { chats: await caller.listAlertChats(), rowsRead };
};

describe('the list of the emergency alerts', () => {
  it('shows who raised an alert, what happened and where, next to what was said last', async () => {
    const { chats } = await listOf([...opening, message(4, 'TEXT_MSG', { text: 'Wir warten' })], 4);

    expect(chats).toMatchObject([
      {
        name: 'Notfall von Anna Muster',
        unreadCount: 2,
        messageCount: 4,
        lastMessage: { id: 'message-4', messagePreview: 'Wir warten' },
        alert: {
          raisedAt: RAISED_AT,
          raisedBy: 'Anna Muster',
          answer: 'Unfall',
          location: { latitude: 46.5, longitude: 8.3 },
        },
      },
    ]);
  });

  it('reads the same messages of an alert however much was written in it', async () => {
    const written = Array.from({ length: 50 }, (_, index) =>
      message(index + 4, 'TEXT_MSG', { text: `Nachricht ${index}` }),
    );
    const { chats, rowsRead } = await listOf([...opening, ...written], 53);

    expect(chats[0]?.messageCount).toBe(53);
    expect(rowsRead.map(({ seq }) => seq).toSorted((a, b) => a - b)).toEqual([1, 2, 3, 53]);
  });

  it('shows the message before it once the newest one is removed', async () => {
    const { chats } = await listOf([...opening, message(4, 'TEXT_MSG', { text: 'Wir warten' })], 5);

    expect(chats[0]?.lastMessage?.id).toBe('message-4');
  });

  it('lists an alert without any message', async () => {
    const { chats } = await listOf([], 0);

    expect(chats[0]?.lastMessage?.id).toBe('unknown');
    expect(chats[0]?.alert).toBeUndefined();
  });
});
