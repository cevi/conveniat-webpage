jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('payload', () => ({ getPayload: jest.fn() }));
const mockPublish = jest.fn<Promise<void>, unknown[]>(() => Promise.resolve());
jest.mock('@/lib/db/chat-pubsub', () => ({
  chatPubSub: { publish: (...arguments_: unknown[]): unknown => mockPublish(...arguments_) },
}));
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  get default(): unknown {
    return mockPrisma;
  },
}));

import { syncPiketMembersToOpenChats } from '@/features/chat/api/utils/piket-service';
import type { Payload } from 'payload';

interface Chat {
  uuid: string;
  status: string;
  type: string;
  archivedAt: Date | null;
  chatMemberships: { userId: string; hasDeleted?: boolean }[];
}

let chats: Chat[];
let messagesInChat: string[];

/** Answers a `where` of plain equalities, `null` and `{ in: [...] }`, as Prisma would. */
const matches = (chat: Chat, where: Record<string, unknown>): boolean =>
  Object.entries(where).every(([key, condition]) => {
    const value = chat[key as keyof Chat];
    if (condition !== null && typeof condition === 'object' && 'in' in condition) {
      return (condition.in as unknown[]).includes(value);
    }
    return value === condition;
  });

const mockPrisma = {
  chat: {
    findMany: ({ where }: { where: Record<string, unknown> }): Promise<Chat[]> =>
      Promise.resolve(chats.filter((chat) => matches(chat, where))),
    update: (): Promise<void> => Promise.resolve(),
  },
  user: { upsert: (): Promise<void> => Promise.resolve() },
  chatMembership: {
    updateManyAndReturn: ({
      where,
    }: {
      where: { chatId: string; userId: string };
    }): Promise<{ userId: string }[]> => {
      const returned = (
        chats.find((chat) => chat.uuid === where.chatId)?.chatMemberships ?? []
      ).filter((m) => m.userId === where.userId && m.hasDeleted === true);
      for (const membership of returned) membership.hasDeleted = false;
      return Promise.resolve(returned.map(({ userId }) => ({ userId })));
    },
    upsert: ({ create }: { create: { chatId: string; userId: string } }): Promise<void> => {
      chats.find((chat) => chat.uuid === create.chatId)?.chatMemberships.push(create);
      return Promise.resolve();
    },
  },
  message: {
    create: ({ data }: { data: { chatId: string } }): Promise<unknown> => {
      messagesInChat.push(data.chatId);
      return Promise.resolve({ uuid: `message-${messagesInChat.length}`, createdAt: new Date() });
    },
  },
};

const payload = {
  find: (): Promise<unknown> =>
    Promise.resolve({
      docs: [
        {
          id: 'shift-1',
          startTime: new Date(Date.now() - 3_600_000).toISOString(),
          endTime: new Date(Date.now() + 3_600_000).toISOString(),
          chatTypes: ['EMERGENCY', 'FORUM'],
          users: [{ id: 'piket-1', fullName: 'Lea Muster' }],
        },
      ],
    }),
} as unknown as Payload;

const emergencyChat = (uuid: string, archivedAt: Date | null): Chat => ({
  uuid,
  status: 'OPEN',
  type: 'EMERGENCY',
  archivedAt,
  chatMemberships: [{ userId: 'reporter' }],
});

beforeEach(() => {
  messagesInChat = [];
  mockPublish.mockClear();
  chats = [
    emergencyChat('open-chat', null),
    emergencyChat('archived-chat', new Date(Date.now() - 60_000)),
  ];
});

describe('syncPiketMembersToOpenChats', () => {
  it('adds the piket member to an open emergency chat', async () => {
    await syncPiketMembersToOpenChats(payload);

    const openChat = chats.find((chat) => chat.uuid === 'open-chat');
    expect(openChat?.chatMemberships.map((m) => m.userId)).toContain('piket-1');
    expect(messagesInChat).toEqual(['open-chat']);
  });

  it('brings an open case back to a piket member who hid it, without adding them twice', async () => {
    chats[0]?.chatMemberships.push({ userId: 'piket-1', hasDeleted: true });

    await syncPiketMembersToOpenChats(payload);

    expect(chats[0]?.chatMemberships).toEqual([
      { userId: 'reporter' },
      { userId: 'piket-1', hasDeleted: false },
    ]);
    expect(messagesInChat).toEqual([]);
    expect(mockPublish).toHaveBeenCalledWith(
      'piket-1',
      expect.objectContaining({ type: 'new_chat', chatId: 'open-chat' }),
    );
  });

  // the sync runs again and again, so it would undo hiding a conversation within a minute
  it('leaves an open forum conversation hidden for a piket member who hid it', async () => {
    const membership = { userId: 'piket-1', hasDeleted: true };
    chats = [
      {
        ...emergencyChat('conversation', null),
        type: 'FORUM_CONVERSATION',
        chatMemberships: [membership],
      },
    ];

    await syncPiketMembersToOpenChats(payload);

    expect(membership.hasDeleted).toBe(true);
    expect(mockPublish).not.toHaveBeenCalled();
  });

  it('leaves an archived emergency chat untouched', async () => {
    await syncPiketMembersToOpenChats(payload);

    const archivedChat = chats.find((chat) => chat.uuid === 'archived-chat');
    expect(archivedChat?.chatMemberships).toEqual([{ userId: 'reporter' }]);
    expect(messagesInChat).not.toContain('archived-chat');
  });
});
