import { USER_RELEVANT_MESSAGE_EVENTS } from '@/features/chat/api/definitions';
import type { ChatMessage } from '@/features/chat/api/types';
import { toChatMessages } from '@/features/chat/api/utils/to-chat-messages';
import { ChatType, MessageEventType } from '@/lib/prisma/enums';
import { trpcBaseProcedure } from '@/trpc/init';
import { createLogger } from '@/utils/server-logger';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';

const logger = createLogger('chat:messages-after');

/**
 * How many messages one gap may hand over. A chat that moved further than this is refetched
 * by the client instead of caught up message by message, the way it was before the cursor,
 * see #2794 step 2.
 */
const DELTA_LIMIT = 100;

/**
 * The messages of a chat a client has not seen yet, like Matrix's `/sync?since=`: what a
 * stream missed while it was down, read from the positions (`seq`) the client already holds
 * instead of refetching the pages it has. A message edited, deleted or reacted to does not
 * raise a position; the chat's `contentChangeSeq` tells the client about those, and it
 * refetches the chat then, see `Chat.contentChangeSeq`.
 *
 * Replies come along, because a thread summary and an open thread read them; the root
 * messages of a forum topic do not, because the topic page reads its posts elsewhere, as
 * `getChatMessages` keeps them out of the chat's message list.
 */
export const getMessagesAfter = trpcBaseProcedure
  .input(
    z.object({
      chatId: z.uuid(),
      afterSeq: z.number().int().min(0),
    }),
  )
  .query(async ({ input, ctx }): Promise<{ items: ChatMessage[]; hasMore: boolean }> => {
    const { chatId, afterSeq } = input;
    const { prisma } = ctx;

    // Verify chat existence and access, the way `getChatMessages` does
    const chat = await prisma.chat.findUnique({
      where: { uuid: chatId },
      include: {
        chatMemberships: {
          where: { userId: ctx.user.uuid },
        },
      },
    });

    if (!chat || chat.chatMemberships.length === 0) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: `Chat with ID ${chatId} not found or access denied`,
      });
    }

    logger.debug('Reading the messages a gap left behind', {
      'chat.id': chatId,
      'chat.after_seq': afterSeq,
    });

    const messages = await prisma.message.findMany({
      take: DELTA_LIMIT + 1, // the extra row answers whether the gap holds more
      where: {
        chatId: chat.uuid,
        seq: { gt: afterSeq },
        ...(chat.type === ChatType.FORUM || chat.type === ChatType.FORUM_CONVERSATION
          ? { OR: [{ forumPost: null }, { parentId: { not: null } }] }
          : {}),
      },
      orderBy: { seq: 'asc' },
      include: {
        messageEvents: {
          where: { type: { in: USER_RELEVANT_MESSAGE_EVENTS } },
          orderBy: { uuid: 'desc' },
        },
        contentVersions: {
          take: 1,
          orderBy: { revision: 'desc' },
        },
        sender: { select: { name: true, profilePictureVersion: true } },
        reactions: {
          include: {
            user: {
              select: {
                name: true,
              },
            },
          },
        },
        replies: {
          where: {
            senderId: { not: ctx.user.uuid },
            messageEvents: {
              none: {
                type: MessageEventType.READ,
                userId: ctx.user.uuid,
              },
            },
          },
          take: 1,
        },
      },
    });

    const hasMore = messages.length > DELTA_LIMIT;
    if (hasMore) messages.pop();

    logger.debug('The gap held messages', {
      'chat.id': chatId,
      'chat.count': messages.length,
      'chat.has_more': hasMore,
    });

    const items = await toChatMessages(prisma, ctx.user, ctx.locale, chat, messages);

    return { items, hasMore };
  });
