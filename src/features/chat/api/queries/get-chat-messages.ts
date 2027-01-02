import { USER_RELEVANT_MESSAGE_EVENTS } from '@/features/chat/api/definitions';
import type { ChatMessage } from '@/features/chat/api/types';
import { toChatMessages } from '@/features/chat/api/utils/to-chat-messages';
import { ChatType, MessageEventType } from '@/lib/prisma/enums';
import { trpcBaseProcedure } from '@/trpc/init';
import { createLogger } from '@/utils/server-logger';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';

const logger = createLogger('chat:messages');

export const getChatMessages = trpcBaseProcedure
  .input(
    z.object({
      chatId: z.uuid(),
      cursor: z.string().nullish(), // Use message UUID as cursor
      limit: z.number().min(1).max(100).default(25),
      parentId: z.uuid().optional(),
    }),
  )
  .query(
    async ({ input, ctx }): Promise<{ items: ChatMessage[]; nextCursor: string | undefined }> => {
      const { chatId, cursor, limit, parentId } = input;
      const { prisma } = ctx;

      // Verify chat existence and access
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

      // A forum topic's posts come from the forum router, its chat lists only the comments of
      // one post, and those of a private report or a post waiting for approval only to whom
      // sees it. Loaded here, so a chat does not pull in the piket schedule the check reads.
      if (chat.type === ChatType.FORUM && parentId !== undefined) {
        const { canSeeForumPost, findForumPostVisibility } =
          await import('@/features/chat/api/forum/forum-visibility');
        const post = await findForumPostVisibility(prisma, parentId);
        if (post !== undefined && !(await canSeeForumPost(prisma, ctx.user, post))) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: `Chat with ID ${chatId} not found or access denied`,
          });
        }
      }

      logger.debug('Fetching chat messages', {
        'chat.id': chatId,
        'chat.cursor': cursor,
        'chat.limit': limit,
        'chat.parent_id': parentId,
      });

      const messages = await prisma.message.findMany({
        take: limit + 1, // Get an extra item at the end to know if there's a next page
        where: {
          chatId: chat.uuid,
          parentId: parentId ?? null,
          ...((chat.type === ChatType.FORUM || chat.type === ChatType.FORUM_CONVERSATION) &&
          parentId === undefined
            ? { forumPost: null }
            : {}),
        },
        ...(cursor == undefined ? {} : { cursor: { uuid: cursor }, skip: 1 }),
        orderBy: { seq: 'desc' },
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
            take: 1, // We only need to know if at least one exists
          },
        },
      });

      let nextCursor: string | undefined;
      if (messages.length > limit) {
        messages.pop();
        // the last message of this page, as the next one starts after its cursor
        nextCursor = messages.at(-1)?.uuid;
      }

      logger.debug('Chat message page resolved', {
        'chat.id': chatId,
        'chat.count': messages.length,
        'chat.limit': limit,
        'chat.next_cursor': nextCursor,
      });

      const items = await toChatMessages(prisma, ctx.user, ctx.locale, chat, messages);

      return {
        items,
        nextCursor,
      };
    },
  );
