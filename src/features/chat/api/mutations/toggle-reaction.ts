import { chatError } from '@/features/chat/api/chat-errors';
import { assertChatNotArchived } from '@/features/chat/api/checks/assert-can-write-in-chat';
import { bumpChatContentChangeSeq } from '@/features/chat/api/utils/bump-chat-content-seq';

import { type ChatRealtimeEvent, chatPubSub } from '@/lib/db/chat-pubsub';
import poolPrisma from '@/lib/db/prisma';
import { ChatCapability, ChatType } from '@/lib/prisma/enums';
import { trpcBaseProcedure } from '@/trpc/init';
import { databaseTransactionWrapper } from '@/trpc/middleware/database-transaction-wrapper';
import { createLogger } from '@/utils/server-logger';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';

const logger = createLogger('chat:mutations');

/**
 * Room for the longest emoji a picker offers: a ZWJ family or a flag with a skin tone takes
 * up to 11 UTF-16 units. Anything longer is text, not an emoji.
 */
const EMOJI_MAX_LENGTH = 16;

/** As many as the reaction menu offers, so the app never runs into it. */
const MAX_REACTIONS_PER_USER_AND_MESSAGE = 6;

const toggleReactionInputSchema = z.object({
  messageId: z.uuid('Invalid message ID format.'),
  emoji: z.string().min(1, 'Emoji cannot be empty.').max(EMOJI_MAX_LENGTH, 'Emoji is too long.'),
});

export const toggleReaction = trpcBaseProcedure
  .input(toggleReactionInputSchema)
  .use(databaseTransactionWrapper)
  .mutation(async ({ input, ctx }) => {
    const { user, prisma } = ctx;
    const { messageId, emoji } = input;

    // 1. Fetch the message to get its chatId
    const message = await prisma.message.findUnique({
      where: { uuid: messageId },
    });

    if (!message) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Message not found.',
      });
    }

    // a deleted message has nothing left to react to, see `deleteMessage`
    if (message.deletedAt instanceof Date) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'This message was deleted.' });
    }

    // 2. Fetch the chat details and the user's membership
    const chat = await prisma.chat.findUnique({
      where: { uuid: message.chatId },
      select: {
        uuid: true,
        type: true,
        capabilities: true,
        archivedAt: true,
        chatMemberships: {
          where: { userId: user.uuid },
          select: {
            chatPermission: true,
          },
        },
      },
    });

    const membership = chat?.chatMemberships[0];
    if (!chat || !membership) {
      throw new TRPCError({
        code: 'FORBIDDEN',
        message: 'You are not a member of this chat.',
      });
    }

    assertChatNotArchived(chat);

    // A post waiting for approval or a hidden one is seen, and liked, only by its author and its
    // moderators, and so are its comments, and so is a hidden comment. Loaded here, so a
    // reaction elsewhere does not pull in the piket schedule the check reads.
    const forumVisibility =
      chat.type === ChatType.FORUM
        ? await import('@/features/chat/api/forum/forum-visibility')
        : undefined;
    const forumThread = await forumVisibility?.findForumPostVisibility(
      prisma,
      message.parentId ?? message.uuid,
    );
    if (
      forumVisibility !== undefined &&
      forumThread !== undefined &&
      (!(await forumVisibility.canSeeForumPost(prisma, user, forumThread)) ||
        (await forumVisibility.isForumMessageHiddenFrom(prisma, user, message.uuid)))
    ) {
      // answers like a message that does not exist
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Message not found.' });
    }

    // 3. Permission checks: Emoji reactions must be enabled for the chat
    if (!chat.capabilities.includes(ChatCapability.EMOJI_REACTIONS)) {
      throw new TRPCError({
        code: 'FORBIDDEN',
        message: 'Emoji reactions are not enabled for this chat.',
      });
    }

    // 4. Toggle reaction: delete if exists, create if not. Two taps of the same person on the
    // same message wait for each other here, so the second reads what the first wrote: crossing
    // taps on two emojis cannot both pass the cap below, and two taps on one emoji toggle twice.
    // Prefixed, because `updateMessageContent` locks on the bare message id.
    await prisma.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`reaction:${messageId}:${user.uuid}`}, 0))`;
    const existingReaction = await prisma.messageReaction.findUnique({
      where: {
        messageId_userId_emoji: {
          messageId,
          userId: user.uuid,
          emoji,
        },
      },
    });

    if (existingReaction) {
      // deleting the message removes its reactions without taking the lock above
      await prisma.messageReaction.deleteMany({
        where: {
          uuid: existingReaction.uuid,
        },
      });
    } else {
      const reactionCount = await prisma.messageReaction.count({
        where: { messageId, userId: user.uuid },
      });
      if (reactionCount >= MAX_REACTIONS_PER_USER_AND_MESSAGE) {
        throw chatError('BAD_REQUEST', 'tooManyReactions', {
          max: MAX_REACTIONS_PER_USER_AND_MESSAGE,
        });
      }

      await prisma.messageReaction.create({
        data: { messageId, userId: user.uuid, emoji },
      });
    }
    // a reaction added or taken is a content change the seq of the message does not show,
    // see `Chat.contentChangeSeq`
    await bumpChatContentChangeSeq(prisma, message.chatId);

    // 5. Publish the real-time event once the reaction is committed, so clients that
    // refetch on it read the new reaction. The forum's do: a like is a count on the post there,
    // and not everybody the event reaches may see a hidden comment.
    const isForum = chat.type === ChatType.FORUM || chat.type === ChatType.FORUM_CONVERSATION;
    ctx.afterTransactionCommit(() => {
      const event: ChatRealtimeEvent = {
        type: 'message_updated',
        chatId: message.chatId,
        senderId: user.uuid,
        message: {
          id: message.uuid,
          createdAt: message.createdAt,
          messagePayload: {},
          senderId: message.senderId ?? undefined,
          status: 'STORED',
          type: message.type,
          parentId: message.parentId ?? undefined,
        },
        ...(isForum
          ? {}
          : {
              reaction: {
                emoji,
                userId: user.uuid,
                userName: user.name,
                added: existingReaction === null,
              },
            }),
      };
      // a restricted forum post's goes only to who sees it
      (forumVisibility !== undefined && forumThread !== undefined
        ? forumVisibility.publishForumThreadEvent(poolPrisma, forumThread, event)
        : chatPubSub.publish(event)
      ).catch((error: unknown) => {
        logger.error('Failed to publish the message_updated event', {
          error,
          'chat.id': message.chatId,
          'message.id': message.uuid,
        });
      });
    });

    return { success: true };
  });
