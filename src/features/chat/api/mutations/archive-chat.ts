import { chatError } from '@/features/chat/api/chat-errors';
import { canUserArchiveChat } from '@/features/chat/api/checks/can-user-archive-chat';
import { chatChangeLimit } from '@/features/chat/api/checks/limit-chat-changes';
import { findChatByUuid } from '@/features/chat/api/database-interactions/find-chat-by-uuid';
import { markChatAsArchived } from '@/features/chat/api/database-interactions/mark-chat-as-archived';
import { isChatArchived, SYSTEM_SENDER_ID } from '@/lib/chat-shared';
import { type ChatRealtimeEvent, chatPubSub } from '@/lib/db/chat-pubsub';
import { ChatStatus, ChatType, MessageEventType, MessageType } from '@/lib/prisma/enums';
import { invariantError } from '@/trpc/error-formatter';
import { trpcBaseProcedure } from '@/trpc/init';
import { databaseTransactionWrapper } from '@/trpc/middleware/database-transaction-wrapper';
import { createLogger } from '@/utils/server-logger';
import { z } from 'zod';

const logger = createLogger('chat:mutations');

const archiveChatMutationSchema = z.object({
  chatUuid: z.string(),
});

/**
 * Closes a group for everyone: it stays readable, but nobody writes in it any more. It stays in
 * every member's list, the caller's included; taking it out of one's own is `hideChat`.
 */
export const archiveChat = trpcBaseProcedure
  .input(archiveChatMutationSchema)
  .use(chatChangeLimit)
  .use(databaseTransactionWrapper) // use a DB transaction for this mutation
  .mutation(async ({ input, ctx }) => {
    const { user, prisma } = ctx;
    const { chatUuid } = input;

    const chat = await findChatByUuid(chatUuid, prisma);

    // first, so a stranger learns nothing about the chat; also somebody removed a moment ago
    if (!chat.chatMemberships.some((membership) => membership.userId === user.uuid)) {
      throw chatError('FORBIDDEN', 'cannotCloseChat');
    }
    if (chat.type === ChatType.FORUM || chat.type === ChatType.ANNOUNCEMENT) {
      throw invariantError('FORBIDDEN', 'This chat type cannot be closed for everyone.');
    }
    // the release before this one deleted private, course and emergency chats through here
    if (chat.type !== ChatType.GROUP) throw chatError('FORBIDDEN', 'cannotCloseChat');
    // by an admin of the group, or from the admin panel, which leaves `archivedAt` alone
    if (isChatArchived(chat) || chat.status === ChatStatus.CLOSED) {
      throw chatError('BAD_REQUEST', 'chatAlreadyClosed');
    }
    if (!canUserArchiveChat(user, chat)) throw chatError('FORBIDDEN', 'cannotCloseChat');

    const archived = await markChatAsArchived(chat, user.name, prisma);
    if (archived === undefined) throw chatError('BAD_REQUEST', 'chatAlreadyClosed');
    const { archivedAt, systemMessage, payload } = archived;

    ctx.afterTransactionCommit(() => {
      const events: ChatRealtimeEvent[] = [
        {
          type: 'new_message',
          chatId: chat.uuid,
          senderId: SYSTEM_SENDER_ID,
          message: {
            id: systemMessage.uuid,
            createdAt: systemMessage.createdAt,
            messagePayload: payload,
            senderId: SYSTEM_SENDER_ID,
            status: MessageEventType.STORED,
            type: MessageType.SYSTEM_MSG,
          },
        },
        {
          type: 'chat_updated',
          chatId: chat.uuid,
          senderId: SYSTEM_SENDER_ID,
          chat: {
            status: chat.status,
            capabilities: chat.capabilities,
            archivedAt: archivedAt.toISOString(),
          },
        },
      ];
      for (const event of events) {
        chatPubSub.publish(event).catch((error: unknown) => {
          logger.error('Failed to publish the closing of a chat', {
            error,
            'chat.id': chat.uuid,
            'chat.event.type': event.type,
          });
        });
      }
    });
  });
