import type { Context } from '@/trpc/init';
import { createCallerFactory, createTRPCRouter } from '@/trpc/init';

jest.mock('@/utils/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));
jest.mock('@/lib/db/redis', () => ({
  // every rate limit counter at its first call
  redis: { eval: (): Promise<number> => Promise.resolve(1) },
}));
const publish = jest.fn<Promise<void>, unknown[]>(() => Promise.resolve());
jest.mock('@/lib/db/chat-pubsub', () => ({
  chatPubSub: { publish: (...arguments_: unknown[]): unknown => publish(...arguments_) },
}));
jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
jest.mock('@/utils/get-locale-from-cookies', () => ({
  getLocaleFromCookies: jest.fn().mockResolvedValue('de'),
}));
// Only the wire transformer; a direct caller never serializes anything.
jest.mock('superjson', () => ({
  __esModule: true,
  default: {
    serialize: (value: unknown): { json: unknown } => ({ json: value }),
    deserialize: (value: { json: unknown }): unknown => value.json,
  },
}));

import { archiveChat } from '@/features/chat/api/mutations/archive-chat';
import { formatMessageContent } from '@/features/chat/components/chat-view/message/utils/format-message-content';
import { isChatArchived } from '@/lib/chat-shared';
import { ChatCapability, ChatMembershipPermission, ChatStatus, ChatType } from '@/lib/prisma/enums';
import type { StaticTranslationString } from '@/types/types';

const CHAT_ID = 'chat-1';

interface StoredChat {
  uuid: string;
  type: ChatType;
  status: ChatStatus;
  capabilities: ChatCapability[];
  archivedAt: Date | null;
  lastUpdate: Date;
}

let chat: StoredChat;
/** What a second admin read before the first one closed the chat. */
let crossedRead: StoredChat | undefined;
let systemMessages: StaticTranslationString[];

/** The chat tables, with just enough of Prisma's behaviour for this procedure. */
const prisma = {
  $transaction: async <T>(callback: (tx: unknown) => Promise<T>): Promise<T> => {
    const result = await callback(prisma);
    // nothing may be announced before the commit
    expect(publish).not.toHaveBeenCalled();
    return result;
  },
  chat: {
    findUniqueOrThrow: (): Promise<unknown> =>
      Promise.resolve({
        ...(crossedRead ?? chat),
        chatMemberships: [
          { userId: 'owner', chatPermission: ChatMembershipPermission.OWNER },
          { userId: 'admin', chatPermission: ChatMembershipPermission.ADMIN },
          { userId: 'anna', chatPermission: ChatMembershipPermission.MEMBER },
          { userId: 'guest', chatPermission: ChatMembershipPermission.GUEST },
        ].map((m) => ({ ...m, chatId: CHAT_ID, hasDeleted: false })),
      }),
    updateMany: ({
      where,
      data,
    }: {
      where: { archivedAt: Date | null };
      data: { archivedAt: Date; lastUpdate: Date };
    }): Promise<{ count: number }> => {
      if (chat.archivedAt !== where.archivedAt) return Promise.resolve({ count: 0 });
      chat = { ...chat, ...data };
      return Promise.resolve({ count: 1 });
    },
  },
  message: {
    create: ({
      data,
    }: {
      data: { contentVersions: { create: { payload: StaticTranslationString }[] } };
    }): Promise<unknown> => {
      systemMessages.push(...data.contentVersions.create.map(({ payload }) => payload));
      return Promise.resolve({ uuid: 'system-message', createdAt: new Date() });
    },
  },
};

const createCaller = createCallerFactory(createTRPCRouter({ archiveChat }));
const closeAs = (uuid: string): Promise<unknown> =>
  createCaller({
    user: { uuid, group_ids: [], name: `Name of ${uuid}` },
    prisma,
    locale: 'de',
  } as unknown as Context).archiveChat({ chatUuid: CHAT_ID });

beforeEach(() => {
  publish.mockClear();
  systemMessages = [];
  crossedRead = undefined;
  chat = {
    uuid: CHAT_ID,
    type: ChatType.GROUP,
    status: ChatStatus.OPEN,
    capabilities: [ChatCapability.CAN_SEND_MESSAGES],
    archivedAt: null,
    lastUpdate: new Date(0),
  };
});

const expectUntouched = (): void => {
  expect(isChatArchived(chat)).toBe(false);
  expect(systemMessages).toEqual([]);
  expect(publish).not.toHaveBeenCalled();
};

describe('closing a group for everyone', () => {
  it.each(['owner', 'admin'])('closes it for its %s and moves it up in the lists', async (who) => {
    await closeAs(who);

    expect(isChatArchived(chat)).toBe(true);
    expect(chat.lastUpdate).toEqual(chat.archivedAt);
  });

  it('says who closed it in all three locales', async () => {
    await closeAs('owner');

    expect(systemMessages).toHaveLength(1);
    const payload = systemMessages[0] as StaticTranslationString;
    expect(formatMessageContent(payload, 'de')).toEqual([
      'Dieser Chat wurde von Name of owner geschlossen.',
    ]);
    expect(formatMessageContent(payload, 'en')).toEqual(['This chat was closed by Name of owner.']);
    expect(formatMessageContent(payload, 'fr')).toEqual(['Ce chat a été fermé par Name of owner.']);
  });

  it('tells open clients about the message and that the chat is archived', async () => {
    await closeAs('owner');

    expect(publish).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'new_message', chatId: CHAT_ID, senderId: 'system' }),
    );
    expect(publish).toHaveBeenCalledWith({
      type: 'chat_updated',
      chatId: CHAT_ID,
      senderId: 'system',
      chat: {
        status: ChatStatus.OPEN,
        capabilities: [ChatCapability.CAN_SEND_MESSAGES],
        archivedAt: chat.archivedAt?.toISOString(),
      },
    });
  });

  it.each(['anna', 'guest', 'stranger'])('is refused to %s', async (who) => {
    await expect(closeAs(who)).rejects.toMatchObject({
      code: 'FORBIDDEN',
      reason: 'cannotCloseChat',
    });
    expectUntouched();
  });

  it('is refused once the group is closed', async () => {
    chat.archivedAt = new Date(Date.now() - 60_000);

    await expect(closeAs('owner')).rejects.toMatchObject({ reason: 'chatAlreadyClosed' });
    expect(systemMessages).toEqual([]);
  });

  it('is refused once the group was closed from the admin panel', async () => {
    chat.status = ChatStatus.CLOSED;

    await expect(closeAs('owner')).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      reason: 'chatAlreadyClosed',
    });
    expectUntouched();
  });

  it('leaves one message when two admins close it at the same moment', async () => {
    const read = { ...chat };
    await closeAs('owner');
    publish.mockClear();
    crossedRead = read;

    await expect(closeAs('admin')).rejects.toMatchObject({ reason: 'chatAlreadyClosed' });
    expect(systemMessages).toHaveLength(1);
  });
});

describe('chats nobody closes for the others', () => {
  it.each([
    ChatType.ONE_TO_ONE,
    ChatType.COURSE_GROUP,
    ChatType.EMERGENCY,
    ChatType.SUPPORT_GROUP,
    ChatType.FORUM_CONVERSATION,
  ])('refuses the owner of a %s chat with a reason', async (type) => {
    chat.type = type;

    await expect(closeAs('owner')).rejects.toMatchObject({
      code: 'FORBIDDEN',
      reason: 'cannotCloseChat',
    });
    expectUntouched();
  });

  it.each([ChatType.ANNOUNCEMENT, ChatType.FORUM])(
    'refuses a %s chat, which our client never asks for',
    async (type) => {
      chat.type = type;

      const refusal = await closeAs('owner').catch((error: unknown) => error);

      expect(refusal).toMatchObject({ code: 'FORBIDDEN' });
      expect(refusal).not.toHaveProperty('reason');
      expectUntouched();
    },
  );
});
