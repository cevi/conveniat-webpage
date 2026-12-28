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
jest.mock('payload', () => ({
  getPayload: jest.fn().mockResolvedValue({
    find: (): Promise<{ docs: unknown[] }> => Promise.resolve({ docs: [] }),
  }),
}));

import { getChatList } from '@/features/chat/api/queries/list-chats';
import { SYSTEM_SENDER_ID } from '@/lib/chat-shared';

const READER = 'anna';

const at = (minutes: number): Date => new Date(Date.UTC(2027, 6, 24, 8, minutes));

interface MessageSetup {
  seq: number;
  senderId?: string;
  senderName?: string;
  deletedAt?: Date | null;
  payload?: unknown;
  eventTypes?: string[];
}

interface ChatSetup {
  id: string;
  /** minutes since the start of the test day */
  lastUpdate: number;
  /** the seq of the chat's last message, 0 while the chat holds none */
  lastMessageSeq?: number;
  messages?: MessageSetup[];
}

/** The one last-message query the list sends, as the test asserts its shape. */
interface LastMessageQuery {
  where: { OR: { chatId: string; seq: number }[] };
  include: {
    sender: { select: { name: true } };
    messageEvents: { where?: unknown; orderBy: { uuid: 'desc' } };
    contentVersions: { take: number; orderBy: { revision: 'desc' } };
  };
}

const messageRow = (chatId: string, message: MessageSetup): Record<string, unknown> => ({
  uuid: `${chatId}-${message.seq}`,
  chatId,
  seq: message.seq,
  createdAt: at(0),
  senderId: message.senderId ?? READER,
  sender: message.senderName === undefined ? null : { name: message.senderName },
  type: 'TEXT_MSG',
  parentId: undefined,
  deletedAt: message.deletedAt ?? null,
  messageEvents: (message.eventTypes ?? []).map((type) => ({ type })),
  contentVersions: [{ payload: message.payload }],
});

/**
 * Postgres holding the reader's memberships of `chats` and their messages. The message read
 * answers the way the unique `(chatId, seq)` index does: a pair names at most one row, see #2791.
 */
const prismaWith = (chats: ChatSetup[]): Record<string, unknown> => ({
  user: { findUnique: jest.fn().mockResolvedValue({ uuid: READER }) },
  chatMembership: {
    groupBy: jest.fn().mockResolvedValue([]),
    findMany: ({ where }: { where: { userId?: string } }): Promise<unknown[]> => {
      if (where.userId !== READER) return Promise.resolve([]);
      return Promise.resolve(
        chats.map((chat) => ({
          lastReadMessageId: null,
          chatPermission: 'MEMBER',
          pinnedAt: null,
          mutedAt: null,
          markedUnread: false,
          chat: {
            uuid: chat.id,
            name: chat.id,
            description: null,
            type: 'GROUP',
            status: 'OPEN',
            caseNumber: null,
            archivedAt: null,
            lastUpdate: at(chat.lastUpdate),
            pinned: false,
            lastMessageSeq: chat.lastMessageSeq ?? 0,
          },
        })),
      );
    },
  },
  message: {
    findMany: jest.fn(
      ({ where }: { where: { OR?: { chatId: string; seq: number }[] } }): Promise<unknown[]> =>
        Promise.resolve(
          (where.OR ?? []).flatMap(({ chatId, seq }) => {
            const chat = chats.find((candidate) => candidate.id === chatId);
            const message = chat?.messages?.find((candidate) => candidate.seq === seq);
            return message === undefined ? [] : [messageRow(chatId, message)];
          }),
        ),
    ),
    // the newest message a chat still holds
    findFirst: jest.fn(({ where }: { where: { chatId: string } }): Promise<unknown> => {
      const newest = chats
        .find((candidate) => candidate.id === where.chatId)
        ?.messages?.toSorted((a, b) => b.seq - a.seq)[0];
      return Promise.resolve(newest === undefined ? null : messageRow(where.chatId, newest));
    }),
    // no unread messages; the message count is the number of rows the chat holds
    groupBy: ({ _count }: { _count: { uuid?: true } }): Promise<unknown[]> =>
      Promise.resolve(
        _count.uuid === true
          ? []
          : chats
              .filter((chat) => (chat.messages?.length ?? 0) > 0)
              .map((chat) => ({
                chatId: chat.id,
                _count: { _all: chat.messages?.length ?? 0 },
              })),
      ),
  },
});

const createCaller = createCallerFactory(createTRPCRouter({ getChatList }));
const listOf = (chats: ChatSetup[]): ReturnType<ReturnType<typeof createCaller>['getChatList']> =>
  createCaller({
    user: { uuid: READER, group_ids: [], name: 'Anna', email: 'anna@example.test' },
    prisma: prismaWith(chats),
    locale: 'de',
  } as unknown as Context).getChatList({});

describe('the chat list’s last message', () => {
  it('shows the message the chat’s lastMessageSeq names, not an older one', async () => {
    const chats = await listOf([
      {
        id: 'cevi-uster',
        lastUpdate: 10,
        lastMessageSeq: 3,
        messages: [
          { seq: 1, senderName: 'Anna', payload: { text: 'alt' } },
          { seq: 2, senderName: 'Sam', payload: { text: 'mittel' } },
          {
            seq: 3,
            senderId: 'beno',
            senderName: 'Beno',
            payload: { text: 'neu' },
            eventTypes: ['READ'],
          },
        ],
      },
    ]);

    expect(chats[0]?.lastMessage).toMatchObject({
      id: 'cevi-uster-3',
      senderId: 'beno',
      senderName: 'Beno',
      messagePreview: 'neu',
      status: 'READ',
    });
  });

  it('previews a deleted last message without its content', async () => {
    const chats = await listOf([
      {
        id: 'zueri-11',
        lastUpdate: 10,
        lastMessageSeq: 2,
        messages: [
          { seq: 1, payload: { text: 'sichtbar' } },
          { seq: 2, payload: { text: 'vertraulich' }, deletedAt: at(5) },
        ],
      },
    ]);

    expect(chats[0]?.lastMessage?.messagePreview).toEqual({
      de: 'Nachricht gelöscht',
      en: 'Message deleted',
      fr: 'Message supprimé',
    });
  });

  it('previews an image with its icon', async () => {
    const chats = await listOf([
      {
        id: 'hof-feuer',
        lastUpdate: 10,
        lastMessageSeq: 1,
        messages: [{ seq: 1, payload: { url: 'images/lagerfeuer.jpg' } }],
      },
    ]);

    expect(chats[0]?.lastMessage).toMatchObject({
      messagePreview: { de: 'Bild' },
      messagePreviewIcon: 'image',
    });
  });

  it('previews an emergency alert with its icon', async () => {
    const chats = await listOf([
      {
        id: 'notfall',
        lastUpdate: 10,
        lastMessageSeq: 1,
        messages: [{ seq: 1, payload: { system_msg_type: 'emergency_alert' } }],
      },
    ]);

    expect(chats[0]?.lastMessage).toMatchObject({
      messagePreview: { de: 'Notfallwarnung' },
      messagePreviewIcon: 'emergency',
    });
  });

  it('shows the message before it once the newest one is removed, as an unpublished announcement', async () => {
    const chats = await listOf([
      {
        id: 'infos-gesamtlager',
        lastUpdate: 10,
        lastMessageSeq: 3,
        messages: [
          { seq: 1, payload: { text: 'Willkommen' } },
          { seq: 2, payload: { text: 'Packliste' } },
        ],
      },
    ]);

    expect(chats[0]?.lastMessage).toMatchObject({
      id: 'infos-gesamtlager-2',
      messagePreview: 'Packliste',
    });
  });

  it('falls back for a chat whose only message was removed', async () => {
    const chats = await listOf([{ id: 'leer', lastUpdate: 10, lastMessageSeq: 1 }]);

    expect(chats[0]?.lastMessage?.messagePreview).toMatchObject({ de: 'Neuer Chat erstellt' });
  });

  it('falls back for a chat that holds no message', async () => {
    const chats = await listOf([{ id: 'neu', lastUpdate: 10 }]);

    expect(chats[0]?.lastMessage).toMatchObject({
      id: 'neu',
      senderId: SYSTEM_SENDER_ID,
      messagePreview: { de: 'Neuer Chat erstellt' },
      status: 'STORED',
    });
  });

  it('reads one message per chat, however many messages the chats hold', async () => {
    const many = Array.from({ length: 50 }, (_, index) => ({
      seq: index + 1,
      payload: { text: `nachricht ${index + 1}` },
    }));
    const prisma = prismaWith([
      { id: 'a', lastUpdate: 20, lastMessageSeq: 50, messages: many },
      { id: 'b', lastUpdate: 10, lastMessageSeq: 50, messages: many },
    ]);

    const chats = await createCaller({
      user: { uuid: READER, group_ids: [], name: 'Anna', email: 'anna@example.test' },
      prisma,
      locale: 'de',
    } as unknown as Context).getChatList({});

    const findMany = (prisma['message'] as { findMany: jest.Mock<unknown, [LastMessageQuery]> })
      .findMany;
    // one query over `(chatId, seq)` for all chats, one row per chat, not every message of them
    expect(findMany).toHaveBeenCalledTimes(1);
    expect((prisma['message'] as { findFirst: jest.Mock }).findFirst).not.toHaveBeenCalled();
    const query = findMany.mock.calls[0]?.[0];
    expect(query?.where.OR).toEqual([
      { chatId: 'a', seq: 50 },
      { chatId: 'b', seq: 50 },
    ]);
    expect(query?.include).toMatchObject({
      sender: { select: { name: true } },
      messageEvents: { orderBy: { uuid: 'desc' } },
      contentVersions: { take: 1, orderBy: { revision: 'desc' } },
    });
    expect(chats.map((chat) => chat.lastMessage?.id)).toEqual(['a-50', 'b-50']);
  });
});
