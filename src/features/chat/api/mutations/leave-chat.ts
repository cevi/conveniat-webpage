import { chatError } from '@/features/chat/api/chat-errors';
import { findChatByUuid } from '@/features/chat/api/database-interactions/find-chat-by-uuid';
import { getLeftGroupMessagePayload } from '@/features/chat/api/utils/system-message-helpers';
import { canLeaveChat } from '@/lib/chat-action-permissions';
import { isChatArchived } from '@/lib/chat-shared';
import { chatPubSub } from '@/lib/db/chat-pubsub';
import { publishMembershipRevoked } from '@/lib/db/publish-membership-revoked';
import { unhideMembershipForUser } from '@/lib/db/unhide-chat-memberships';
import { ChatMembershipPermission, MessageEventType, MessageType } from '@/lib/prisma/enums';
import { trpcBaseProcedure } from '@/trpc/init';
import { databaseTransactionWrapper } from '@/trpc/middleware/database-transaction-wrapper';
import type { PrismaClientOrTransaction } from '@/types/types';
import { createLogger } from '@/utils/server-logger';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';

const logger = createLogger('chat:mutations');

/**
 * Picks who takes over a group chat whose last owner leaves: an admin if there is one,
 * otherwise a member. Among those, the one who wrote last, because they are the most
 * likely to still care about the chat. Guests cannot write, so they never inherit it, and
 * whoever hid the chat only does when nobody else is left.
 */
const findSuccessor = async (
  chatId: string,
  remaining: { userId: string; chatPermission: ChatMembershipPermission; hasDeleted: boolean }[],
  prisma: PrismaClientOrTransaction,
): Promise<string | undefined> => {
  const eligible = remaining.filter(
    (m) =>
      m.chatPermission === ChatMembershipPermission.ADMIN ||
      m.chatPermission === ChatMembershipPermission.MEMBER,
  );
  const visible = eligible.filter((m) => !m.hasDeleted);
  const pool = visible.length > 0 ? visible : eligible;
  const admins = pool.filter((m) => m.chatPermission === ChatMembershipPermission.ADMIN);
  const candidates = (admins.length > 0 ? admins : pool).map((m) => m.userId).sort();
  if (candidates.length === 0) return undefined;

  const lastMessage = await prisma.message.findFirst({
    where: { chatId, senderId: { in: candidates } },
    orderBy: { seq: 'desc' },
    select: { senderId: true },
  });
  return lastMessage?.senderId ?? candidates[0];
};

/**
 * Removes the calling user from a group chat and tells the others with a system message.
 *
 * Only plain group chats can be left: a 1:1 chat has nobody to stay behind, course chats
 * follow the enrolment, and announcement, emergency and support chats are managed for
 * the user. When the last owner leaves, ownership passes on so the chat stays managed.
 *
 * The membership row is deleted, not flagged, so the user can be added again later.
 */
export const leaveChat = trpcBaseProcedure
  .input(z.object({ chatUuid: z.string() }))
  .use(databaseTransactionWrapper)
  .mutation(async ({ input, ctx }) => {
    const { prisma, user } = ctx;
    const { chatUuid } = input;

    const chat = await findChatByUuid(chatUuid, prisma);

    const membership = chat.chatMemberships.find((m) => m.userId === user.uuid);
    if (!membership) {
      throw new TRPCError({ code: 'FORBIDDEN', message: 'You are not a member of this chat.' });
    }

    if (
      !canLeaveChat({ chatType: chat.type, status: chat.status, isArchived: isChatArchived(chat) })
    ) {
      throw chatError('BAD_REQUEST', 'cannotLeaveChat');
    }

    const remaining = chat.chatMemberships.filter((m) => m.userId !== user.uuid);
    const isLastOwner =
      membership.chatPermission === ChatMembershipPermission.OWNER &&
      !remaining.some((m) => m.chatPermission === ChatMembershipPermission.OWNER);

    const successorId =
      isLastOwner && remaining.length > 0
        ? await findSuccessor(chat.uuid, remaining, prisma)
        : undefined;
    if (isLastOwner && remaining.length > 0 && successorId === undefined) {
      throw chatError('PRECONDITION_FAILED', 'noGroupSuccessor');
    }

    // Before the handover, so a second tap that crossed the first stops here instead of handing
    // the chat on and announcing the leave a second time. Its delete waits for the first to commit.
    const { count } = await prisma.chatMembership.deleteMany({
      where: { userId: user.uuid, chatId: chat.uuid },
    });
    if (count === 0) return { success: true };

    if (successorId !== undefined) {
      await prisma.chatMembership.update({
        where: { userId_chatId: { userId: successorId, chatId: chat.uuid } },
        data: { chatPermission: ChatMembershipPermission.OWNER },
      });
      await unhideMembershipForUser({
        prisma,
        chatId: chat.uuid,
        userId: successorId,
        actorId: user.uuid,
        afterCommit: ctx.afterTransactionCommit,
      });
      logger.debug('Chat ownership passed on by a leaving owner', { 'chat.id': chat.uuid });
    }

    const leftMessagePayload = getLeftGroupMessagePayload(user.name);
    const leftMessage = await prisma.message.create({
      data: {
        chatId: chat.uuid,
        type: MessageType.SYSTEM_MSG,
        contentVersions: { create: [{ payload: leftMessagePayload }] },
        messageEvents: {
          create: [{ type: MessageEventType.CREATED }, { type: MessageEventType.STORED }],
        },
      },
    });

    await prisma.chat.update({
      where: { uuid: chat.uuid },
      data: { lastUpdate: new Date() },
    });

    ctx.afterTransactionCommit(() => {
      // Ends the leaver's live subscription to the chat on every device, see the SSE route.
      void publishMembershipRevoked(user.uuid, chat.uuid, user.uuid);

      chatPubSub
        .publish({
          type: 'new_message',
          chatId: chat.uuid,
          senderId: user.uuid,
          message: {
            id: leftMessage.uuid,
            createdAt: leftMessage.createdAt,
            messagePayload: leftMessagePayload,
            senderId: undefined,
            status: MessageEventType.STORED,
            type: MessageType.SYSTEM_MSG,
          },
        })
        .catch((error: unknown) => {
          logger.error('Failed to publish the left-the-chat system message', {
            error,
            'chat.id': chat.uuid,
          });
        });
    });

    return { success: true };
  });
