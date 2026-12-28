import type { Context } from '@/trpc/init';
import { createCallerFactory, createTRPCRouter } from '@/trpc/init';

jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('@/utils/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));
jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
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
// the forum reads its Payload only for senders the Kernteam badges name, and there are none
jest.mock('payload', () => ({ getPayload: jest.fn() }));

import { getMessagesAfter } from '@/features/chat/api/queries/get-messages-after';
import { ChatMembershipPermission, ChatType } from '@/lib/prisma/enums';

const CHAT_ID = '0193f1a0-0000-7000-8000-000000000001';
const OTHER_CHAT_ID = '0193f1a0-0000-7000-8000-000000000002';
const ANNA = 'anna';

/** One stored message, as the delta query reads it. */
interface StoredMessage {
  uuid: string;
  chatId: string;
  seq: number;
  parentId: string | null;
  /** the root posts of a forum topic carry it, their answers do not */
  forumPost: { messageId: string } | null;
  senderId: string;
  text: string;
}

let stored: StoredMessage[];
let chatType: ChatType;
let chatMissing: boolean;

const memberships = [{ userId: ANNA, chatPermission: ChatMembershipPermission.MEMBER }];

const rowOf = (message: StoredMessage): Record<string, unknown> => ({
  uuid: message.uuid,
  chatId: message.chatId,
  seq: message.seq,
  parentId: message.parentId,
  createdAt: new Date(message.seq * 1000),
  senderId: message.senderId,
  sender: { name: message.senderId, profilePictureVersion: null },
  type: 'TEXT_MSG',
  deletedAt: null,
  editedAt: null,
  messageEvents: [{ type: 'STORED' }],
  contentVersions: [{ payload: { text: message.text }, revision: 1 }],
  reactions: [],
  replies: [],
});

const prisma = {
  chat: {
    findUnique: ({
      where,
      include,
    }: {
      where: { uuid: string };
      include?: { chatMemberships: { where: { userId: string } } };
    }): Promise<unknown> =>
      Promise.resolve(
        chatMissing || where.uuid !== CHAT_ID
          ? null
          : {
              uuid: where.uuid,
              type: chatType,
              adminReadAt: null,
              forumTopicId: null,
              chatMemberships: memberships.filter(
                (membership) => membership.userId === include?.chatMemberships.where.userId,
              ),
            },
      ),
  },
  chatMembership: {
    // the Kernteam of a topic, which nobody in these tests is
    findMany: (): Promise<unknown[]> => Promise.resolve([]),
  },
  forumRemoval: { findMany: (): Promise<unknown[]> => Promise.resolve([]) },
  forumFlag: { findMany: (): Promise<unknown[]> => Promise.resolve([]) },
  message: {
    findMany: ({
      where,
      take,
    }: {
      where: {
        chatId: string;
        seq?: { gt: number };
        OR?: [{ forumPost: null }, { parentId: { not: null } }];
      };
      take?: number;
    }): Promise<unknown[]> =>
      Promise.resolve(
        stored
          .filter((message) => message.chatId === where.chatId)
          .filter((message) => where.seq === undefined || message.seq > where.seq.gt)
          // what Postgres does with the forum filter: a message without a post of its own, or an
          // answer to one
          .filter(
            (message) =>
              where.OR === undefined || message.forumPost === null || message.parentId !== null,
          )
          .sort((a, b) => a.seq - b.seq)
          .slice(0, take ?? stored.length)
          .map((message) => rowOf(message)),
      ),
    // the thread summaries of the answers, which have no replies of their own
    groupBy: (): Promise<unknown[]> => Promise.resolve([]),
  },
};

const createCaller = createCallerFactory(createTRPCRouter({ getMessagesAfter }));
const as = (uuid: string): ReturnType<typeof createCaller> =>
  createCaller({
    user: { uuid, group_ids: [], name: uuid, email: `${uuid}@example.test` },
    prisma,
    locale: 'de',
  } as unknown as Context);

beforeEach(() => {
  chatType = ChatType.GROUP;
  chatMissing = false;
  stored = [
    {
      uuid: 'm-1',
      chatId: CHAT_ID,
      seq: 1,
      parentId: null,
      forumPost: null,
      senderId: ANNA,
      text: 'Treffpunkt um 8 beim Hof Cevi Uster',
    },
    {
      uuid: 'm-2',
      chatId: CHAT_ID,
      seq: 2,
      parentId: null,
      forumPost: null,
      senderId: 'benedikt',
      text: 'Ich bin zuerst da',
    },
    {
      uuid: 'm-3',
      chatId: CHAT_ID,
      seq: 3,
      parentId: null,
      forumPost: null,
      senderId: ANNA,
      text: 'Ich auch',
    },
    {
      uuid: 'other-1',
      chatId: OTHER_CHAT_ID,
      seq: 99,
      parentId: null,
      forumPost: null,
      senderId: ANNA,
      text: 'Aus einem anderen Chat',
    },
  ];
});

describe('getMessagesAfter', () => {
  it('hands a member what the chat gained since their cursor, oldest first', async () => {
    const { items, hasMore } = await as(ANNA).getMessagesAfter({ chatId: CHAT_ID, afterSeq: 1 });

    expect(items.map((item) => item.id)).toEqual(['m-2', 'm-3']);
    expect(items.map((item) => item.messagePayload)).toEqual([
      { text: 'Ich bin zuerst da' },
      { text: 'Ich auch' },
    ]);
    expect(hasMore).toBe(false);
  });

  it('answers a chat the caller is not in, and one that does not exist, alike', async () => {
    await expect(
      as('carla').getMessagesAfter({ chatId: CHAT_ID, afterSeq: 0 }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    chatMissing = true;
    await expect(as(ANNA).getMessagesAfter({ chatId: CHAT_ID, afterSeq: 0 })).rejects.toMatchObject(
      { code: 'NOT_FOUND' },
    );
  });

  it('keeps the root posts of a forum topic out, and its answers in', async () => {
    chatType = ChatType.FORUM;
    stored = [
      {
        uuid: 'root-1',
        chatId: CHAT_ID,
        seq: 1,
        parentId: null,
        forumPost: { messageId: 'root-1' },
        senderId: ANNA,
        text: 'Die Pumpe im Hof Züri 11 ist undicht',
      },
      {
        uuid: 'answer-1',
        chatId: CHAT_ID,
        seq: 2,
        parentId: 'root-1',
        forumPost: null,
        senderId: 'benedikt',
        text: 'Wir haben sie gesehen',
      },
      {
        uuid: 'root-2',
        chatId: CHAT_ID,
        seq: 3,
        parentId: null,
        forumPost: { messageId: 'root-2' },
        senderId: 'carla',
        text: 'Ein anderes Thema',
      },
    ];

    const { items } = await as(ANNA).getMessagesAfter({ chatId: CHAT_ID, afterSeq: 0 });

    // the topic pages read their posts elsewhere; the chat's list only ever holds answers
    expect(items.map((item) => item.id)).toEqual(['answer-1']);
  });

  it('hands over at most a hundred messages and says when the gap holds more', async () => {
    stored = Array.from({ length: 150 }, (_, index) => ({
      uuid: `m-${index + 1}`,
      chatId: CHAT_ID,
      seq: index + 1,
      parentId: null,
      forumPost: null,
      senderId: ANNA,
      text: `Nr. ${index + 1}`,
    }));

    const more = await as(ANNA).getMessagesAfter({ chatId: CHAT_ID, afterSeq: 0 });
    expect(more.items).toHaveLength(100);
    expect(more.items[0]?.id).toBe('m-1');
    expect(more.items[99]?.id).toBe('m-100');
    expect(more.hasMore).toBe(true);

    // exactly the limit is not "more"
    const atTheLimit = await as(ANNA).getMessagesAfter({ chatId: CHAT_ID, afterSeq: 50 });
    expect(atTheLimit.items).toHaveLength(100);
    expect(atTheLimit.hasMore).toBe(false);
  });
});
