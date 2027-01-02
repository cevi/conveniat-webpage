import { type ChatImageDetails, isImageKeyOfChat } from '@/lib/chat-images';
import { LARGE_CHAT_THRESHOLD } from '@/lib/chat-shared';
import { unhideMembershipsOnNewMessage } from '@/lib/db/unhide-chat-memberships';
import type { Prisma } from '@/lib/prisma/client';
import { type ChatType, MessageEventType, MessageType } from '@/lib/prisma/enums';
import { invariantError } from '@/trpc/error-formatter';
import type { PrismaClientOrTransaction } from '@/types/types';
import { createLogger } from '@/utils/server-logger';
import { TRPCError } from '@trpc/server';

const logger = createLogger('chat:mutations');

const withNewestContent = {
  contentVersions: { take: 1, orderBy: { revision: 'desc' } },
} satisfies Prisma.MessageInclude;

/**
 * Finds the message a send already stored under its client-generated id, so a replay (an offline
 * outbox, a lost response, a retry) is answered with it instead of storing and announcing it a
 * second time. Call it in the transaction that stores the message, before `storeChatMessage`.
 *
 * @returns the stored message, or undefined for a new one
 * @throws when the id belongs to a message of somebody else or of another chat
 */
export const findReplayedChatMessage = async (
  prisma: PrismaClientOrTransaction,
  { messageId, chatId, senderId }: { messageId: string; chatId: string; senderId: string },
): Promise<Prisma.MessageGetPayload<{ include: typeof withNewestContent }> | undefined> => {
  // Serialise concurrent sends of the same id (two tabs draining the same offline outbox).
  // Without this both could pass the lookup below before either insert commits, and the loser
  // would fail on the primary key instead of being answered with the stored message. The lock is
  // released when the transaction ends.
  await prisma.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${messageId}, 0))`;

  const stored = await prisma.message.findUnique({
    where: { uuid: messageId },
    include: withNewestContent,
  });
  if (!stored) return undefined;

  // The id is client-chosen, so make sure it really is a replay of *this* user's send in *this*
  // chat rather than an attempt to claim someone else's message. Not an invariant: outbox items
  // queued before they carried a userId replay under whoever is signed in on the phone now.
  if (stored.senderId !== senderId || stored.chatId !== chatId) {
    throw new TRPCError({
      code: 'CONFLICT',
      message: 'A different message with this ID already exists.',
    });
  }

  logger.debug('Duplicate send ignored, returning the stored copy', {
    'chat.id': chatId,
    'message.id': messageId,
  });
  return stored;
};

/** What a person sends: an image by its storage key, or a text. */
export type ChatMessageContent =
  | { type: typeof MessageType.IMAGE_MSG; payload: { url: string } & Partial<ChatImageDetails> }
  | {
      type: typeof MessageType.TEXT_MSG | typeof MessageType.LOCATION_MSG;
      payload: {
        text: string;
        quotedMessageId?: string | undefined;
        quotedSnippet?: string | undefined;
      };
    };

/** Refuses an image that was not uploaded to this chat, or that another message shows already. */
const assertImageIsUnused = async (
  prisma: PrismaClientOrTransaction,
  chatId: string,
  key: string,
): Promise<void> => {
  // Only an upload into this very chat, see `getUploadUrl`. Any other URL would be loaded by
  // every member's phone, which is all a tracking pixel needs.
  if (!isImageKeyOfChat(key, chatId)) {
    throw invariantError(
      'BAD_REQUEST',
      'An image message must name an image uploaded to this chat.',
    );
  }

  // An image key belongs to one message. Its sender can delete the message, and a deleted image
  // is not signed again for anyone, see `getDownloadUrl`, so a resent key would let a member take
  // someone else's image away by deleting their own copy. Our client uploads every image under a
  // new key. The lock keeps two sends of one key from both finding it unused.
  await prisma.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
  const keyInUse = await prisma.messageContent.findFirst({
    where: { payload: { path: ['url'], equals: key }, message: { chatId } },
    select: { uuid: true },
  });
  if (keyInUse !== null) {
    throw invariantError('CONFLICT', 'This image belongs to another message.');
  }
};

/**
 * Stores what a person sends into a chat, whether as a member or for the Einsatzzentrale: the
 * message with its events, the time of the chat's last change, and the chat back in the list of
 * those who hid it. Whether the sender may write there is for the caller to decide first.
 *
 * Run it in a transaction, and announce the message with `afterCommit` too.
 */
export const storeChatMessage = async ({
  prisma,
  messageId,
  chatId,
  chatType,
  senderId,
  parentId,
  content,
  afterCommit,
}: {
  prisma: PrismaClientOrTransaction;
  /** the client-generated id, once `findReplayedChatMessage` found it unused */
  messageId?: string | undefined;
  chatId: string;
  chatType: ChatType;
  senderId: string;
  parentId?: string | undefined;
  content: ChatMessageContent;
  /** `ctx.afterTransactionCommit` */
  afterCommit: (callback: () => void) => void;
}): Promise<
  Prisma.MessageGetPayload<{
    include: { sender: { select: { profilePictureVersion: true } } };
  }>
> => {
  if (content.type === MessageType.IMAGE_MSG) {
    await assertImageIsUnused(prisma, chatId, content.payload.url);
  }

  const message = await prisma.message.create({
    data: {
      ...(messageId === undefined ? {} : { uuid: messageId }),
      type: content.type,
      contentVersions: { create: [{ payload: content.payload }] },
      // Columns, not `connect`: the parent key includes the chat, and connecting a parent
      // would take the chat from the parent instead of refusing one from another chat.
      senderId,
      chatId,
      ...(parentId === undefined ? {} : { parentId }),
      messageEvents: {
        create: [
          { type: MessageEventType.CREATED, user: { connect: { uuid: senderId } } },
          { type: MessageEventType.STORED },
        ],
      },
    },
    // the sender's picture for the live event, so it shows like a message read back
    include: { sender: { select: { profilePictureVersion: true } } },
  });

  await prisma.chat.update({ where: { uuid: chatId }, data: { lastUpdate: new Date() } });
  // before the commit, so a push sent after it already counts those the chat came back to
  await unhideMembershipsOnNewMessage({ prisma, chatId, chatType, senderId, afterCommit });

  // Record the DISTRIBUTED events, only for chats with fewer than LARGE_CHAT_THRESHOLD members,
  // the sender included, as `markChatAsRead` and `listChats` count them: a chat they treat as
  // large writes no READ events, so it must get no DISTRIBUTED ones either. The read stops at the
  // threshold, so a large chat costs no more than that.
  const members = await prisma.chatMembership.findMany({
    where: { chatId },
    select: { userId: true },
    take: LARGE_CHAT_THRESHOLD,
  });
  const recipientIds =
    members.length < LARGE_CHAT_THRESHOLD
      ? members.map(({ userId }) => userId).filter((userId) => userId !== senderId)
      : [];
  if (recipientIds.length > 0) {
    await prisma.messageEvent.createMany({
      data: recipientIds.map((userId) => ({
        userId,
        messageId: message.uuid,
        type: MessageEventType.DISTRIBUTED,
      })),
    });
  }

  logger.debug('Message created', { 'chat.id': chatId, 'message.id': message.uuid });
  return message;
};
