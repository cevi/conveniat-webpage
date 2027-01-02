import type { Context } from '@/trpc/init';
import { createCallerFactory, createTRPCRouter } from '@/trpc/init';

jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('payload', () => ({ getPayload: jest.fn() }));
jest.mock('@/utils/auth', () => ({ auth: jest.fn() }));
// reads the forum post after the commit, to find out who hears of the deletion
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: { forumPost: { findUnique: jest.fn().mockResolvedValue(null) } },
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
const mockPublish = jest.fn().mockResolvedValue({});
jest.mock('@/lib/db/chat-pubsub', () => ({
  chatPubSub: { publish: (...args: unknown[]): unknown => mockPublish(...args) },
}));

import { deleteMessage } from '@/features/chat/api/mutations/delete-message';

const CHAT_ID = '0190a5b2-0000-7000-8000-000000000001';
const ANNA = 'anna';
const BEN = 'ben';
const OUTSIDER = 'outsider';
const MEMBERS = new Set([ANNA, BEN]);

interface StoredMessage {
  uuid: string;
  chatId: string;
  senderId: string | null;
  type: string;
  parentId: string | null;
  createdAt: Date;
  deletedAt: Date | null;
  deletedById: string | null;
  chat: { type: string };
  forumPost: { reactedAt: Date | null } | null;
}

let messages: StoredMessage[];
let reactions: { messageId: string; userId: string; emoji: string }[];
let contentChanges: number;
let forumPosts: { messageId: string; answerMessageId: string | null }[];
let flags: { messageId: string; resolvedAt: Date | null }[];
let removals: { messageId: string; kind: string; reviewRequestedAt: Date | null }[];

const seed = (
  senderId: string | null,
  type = 'TEXT_MSG',
  forumPost: StoredMessage['forumPost'] = null,
): string => {
  const uuid = `00000000-0000-4000-8000-${String(messages.length).padStart(12, '0')}`;
  messages.push({
    uuid,
    chatId: CHAT_ID,
    senderId,
    type,
    parentId: null,
    createdAt: new Date(2027, 6, 25, 10, messages.length),
    deletedAt: null,
    deletedById: null,
    chat: { type: forumPost === null ? 'GROUP' : 'FORUM' },
    forumPost,
  });
  return uuid;
};

const prisma = {
  $transaction: <T>(callback: (tx: unknown) => Promise<T>): Promise<T> => callback(prisma),
  message: {
    findFirst: ({
      where,
    }: {
      where: { uuid: string; chat: { chatMemberships: { some: { userId: string } } } };
    }): Promise<StoredMessage | null> => {
      const message = messages.find((m) => m.uuid === where.uuid);
      const isMember = MEMBERS.has(where.chat.chatMemberships.some.userId);
      return Promise.resolve(message !== undefined && isMember ? { ...message } : null);
    },
    findUniqueOrThrow: ({ where }: { where: { uuid: string } }): Promise<StoredMessage> => {
      const message = messages.find((m) => m.uuid === where.uuid);
      if (message === undefined) throw new Error('not found');
      return Promise.resolve({ ...message });
    },
    updateMany: ({
      where,
      data,
    }: {
      where: { uuid: string; deletedAt: null };
      data: { deletedAt: Date; deletedById: string };
    }): Promise<{ count: number }> => {
      const message = messages.find((m) => m.uuid === where.uuid && m.deletedAt === null);
      if (message === undefined) return Promise.resolve({ count: 0 });
      message.deletedAt = data.deletedAt;
      message.deletedById = data.deletedById;
      return Promise.resolve({ count: 1 });
    },
  },
  forumPost: {
    updateMany: ({
      where,
      data,
    }: {
      where: { messageId: string; answerMessageId: string };
      data: { answerMessageId: null };
    }): Promise<{ count: number }> => {
      const matching = forumPosts.filter(
        (post) =>
          post.messageId === where.messageId && post.answerMessageId === where.answerMessageId,
      );
      for (const post of matching) post.answerMessageId = data.answerMessageId;
      return Promise.resolve({ count: matching.length });
    },
  },
  forumFlag: {
    updateMany: ({
      where,
      data,
    }: {
      where: { messageId: string };
      data: { resolvedAt: Date };
    }): Promise<void> => {
      for (const flag of flags) {
        if (flag.messageId === where.messageId) flag.resolvedAt ??= data.resolvedAt;
      }
      return Promise.resolve();
    },
  },
  forumRemoval: {
    updateMany: ({ where }: { where: { messageId: string } }): Promise<void> => {
      for (const removal of removals) {
        if (removal.messageId === where.messageId) removal.reviewRequestedAt = null;
      }
      return Promise.resolve();
    },
  },
  messageReaction: {
    deleteMany: ({ where }: { where: { messageId: string } }): Promise<{ count: number }> => {
      const before = reactions.length;
      reactions = reactions.filter((reaction) => reaction.messageId !== where.messageId);
      return Promise.resolve({ count: before - reactions.length });
    },
  },
  chat: {
    // a deletion hands the message no new position; this counter is what the chat's
    // resync sees, see `Chat.contentChangeSeq`
    update: ({ data }: { data: { contentChangeSeq: { increment: number } } }): Promise<void> => {
      contentChanges += data.contentChangeSeq.increment;
      return Promise.resolve();
    },
  },
};

const createCaller = createCallerFactory(createTRPCRouter({ deleteMessage }));
const as = (uuid: string): ReturnType<typeof createCaller> =>
  createCaller({
    user: { uuid, group_ids: [], name: `Name of ${uuid}`, email: `${uuid}@example.test` },
    prisma,
    locale: 'de',
  } as unknown as Context);

const stored = (uuid: string): StoredMessage | undefined => messages.find((m) => m.uuid === uuid);

beforeEach(() => {
  messages = [];
  reactions = [];
  contentChanges = 0;
  forumPosts = [];
  flags = [];
  removals = [];
  mockPublish.mockClear();
});

describe('deleteMessage', () => {
  it('lets the sender delete their message for everyone, and takes its reactions with it', async () => {
    const messageId = seed(ANNA);
    reactions.push({ messageId, userId: BEN, emoji: '👍' });

    const { deletedAt } = await as(ANNA).deleteMessage({ messageId });

    expect(stored(messageId)).toMatchObject({ deletedAt, deletedById: ANNA });
    expect(reactions).toEqual([]);
    // the chat counts the deletion as the content change it is, so a resync refetches it
    expect(contentChanges).toBe(1);
    expect(mockPublish).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'message_deleted',
        chatId: CHAT_ID,
        message: expect.objectContaining({
          id: messageId,
          messagePayload: {},
          deletedAt,
        }) as unknown,
      }),
    );
  });

  it('keeps the message itself, so its thread and the quotes of it keep their place', async () => {
    const messageId = seed(ANNA);

    await as(ANNA).deleteMessage({ messageId });

    expect(stored(messageId)).toBeDefined();
  });

  it('refuses everyone but the sender, even another member', async () => {
    const messageId = seed(ANNA);

    await expect(as(BEN).deleteMessage({ messageId })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    expect(stored(messageId)?.deletedAt).toBeNull();
    expect(mockPublish).not.toHaveBeenCalled();
  });

  it('tells someone outside the chat nothing about the message', async () => {
    const messageId = seed(ANNA);

    await expect(as(OUTSIDER).deleteMessage({ messageId })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('does not let a reporter take back the questions of their alert', async () => {
    const messageId = seed(ANNA, 'ALERT_QUESTION');

    await expect(as(ANNA).deleteMessage({ messageId })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('changes nothing the second time and answers with the first time', async () => {
    const messageId = seed(ANNA);
    const first = await as(ANNA).deleteMessage({ messageId });

    const second = await as(ANNA).deleteMessage({ messageId });

    expect(second.deletedAt).toEqual(first.deletedAt);
    expect(mockPublish).toHaveBeenCalledTimes(1);
  });

  it('does not let the author take back a forum post someone already answered', async () => {
    const messageId = seed(ANNA, 'TEXT_MSG', { reactedAt: new Date(2027, 6, 25, 11) });

    await expect(as(ANNA).deleteMessage({ messageId })).rejects.toMatchObject({
      reason: 'alreadyAnswered',
    });
    expect(stored(messageId)?.deletedAt).toBeNull();
    expect(mockPublish).not.toHaveBeenCalled();
  });

  it.each([
    ['opens a question again when its marked answer is deleted', true],
    ['keeps the marked answer of a question when another comment is deleted', false],
  ])('%s', async (_, deletesAnswer) => {
    const postId = seed(BEN, 'TEXT_MSG', { reactedAt: null });
    const [answerId, otherId] = [seed(ANNA), seed(ANNA)];
    for (const message of messages.slice(1)) {
      message.parentId = postId;
      message.chat.type = 'FORUM';
    }
    forumPosts.push({ messageId: postId, answerMessageId: answerId });

    await as(ANNA).deleteMessage({ messageId: deletesAnswer ? answerId : otherId });

    expect(forumPosts[0]?.answerMessageId).toBe(deletesAnswer ? null : answerId);
  });

  it('settles the flags and the request for review of a deleted comment, and no others', async () => {
    const postId = seed(BEN, 'TEXT_MSG', { reactedAt: null });
    const [commentId, otherId] = [seed(ANNA), seed(ANNA)];
    for (const message of messages.slice(1)) {
      message.parentId = postId;
      message.chat.type = 'FORUM';
    }
    const requestedAt = new Date(2027, 6, 25, 12);
    for (const messageId of [commentId, otherId]) {
      flags.push({ messageId, resolvedAt: null }, { messageId, resolvedAt: null });
      removals.push({ messageId, kind: 'HIDDEN', reviewRequestedAt: requestedAt });
    }

    await as(ANNA).deleteMessage({ messageId: commentId });

    const open = flags.filter((flag) => flag.resolvedAt === null);
    expect(open.map((flag) => flag.messageId)).toEqual([otherId, otherId]);
    expect(removals).toEqual([
      { messageId: commentId, kind: 'HIDDEN', reviewRequestedAt: null },
      { messageId: otherId, kind: 'HIDDEN', reviewRequestedAt: requestedAt },
    ]);
  });
});
