import { chatError } from '@/features/chat/api/chat-errors';
import { chatChangeLimit } from '@/features/chat/api/checks/limit-chat-changes';
import {
  findOwnChatMembership,
  publishOwnChatListChange,
  updateOwnChatMembership,
} from '@/features/chat/api/database-interactions/update-own-chat-membership';
import { canHideChat, isHelpChatType } from '@/lib/chat-action-permissions';
import { isChatArchived } from '@/lib/chat-shared';
import { ChatStatus, ChatType } from '@/lib/prisma/enums';
import { invariantError } from '@/trpc/error-formatter';
import { trpcBaseProcedure } from '@/trpc/init';
import type { TRPCError } from '@trpc/server';
import { z } from 'zod';

/** Why a chat of this type, open if it is a help chat, stays in the list. */
const hideRefusal = (chatType: ChatType): TRPCError => {
  switch (chatType) {
    case ChatType.FORUM: {
      return invariantError('BAD_REQUEST', 'Forum topics cannot be hidden.');
    }
    case ChatType.ANNOUNCEMENT: {
      return chatError('BAD_REQUEST', 'cannotHideAnnouncement');
    }
    case ChatType.SUPPORT_GROUP: {
      return chatError('BAD_REQUEST', 'cannotHideOpenSupport');
    }
    default: {
      return chatError('BAD_REQUEST', 'cannotHideOpenEmergency');
    }
  }
};

/**
 * Takes a chat out of the caller's own list, or puts it back. Nobody else notices, and the
 * caller stays a member. A new message brings the chat back unless they muted it, see
 * `unhideMembershipsOnNewMessage`, so hiding keeps the mute but drops the pin.
 */
export const hideChat = trpcBaseProcedure
  .input(z.object({ chatId: z.uuid(), hidden: z.boolean() }))
  .use(chatChangeLimit)
  .mutation(async ({ input, ctx }): Promise<{ success: true }> => {
    const { user, prisma } = ctx;
    const { chat, hasDeleted } = await findOwnChatMembership(prisma, user.uuid, input.chatId);

    if (
      input.hidden &&
      !canHideChat({ chatType: chat.type, status: chat.status, isArchived: isChatArchived(chat) })
    ) {
      throw hideRefusal(chat.type);
    }

    if (hasDeleted === input.hidden) return { success: true };

    if (!input.hidden) {
      await updateOwnChatMembership(prisma, user.uuid, input.chatId, { hasDeleted: false });
      return { success: true };
    }

    const hidden = { hasDeleted: true, pinnedAt: null, markedUnread: false };
    if (!isHelpChatType(chat.type)) {
      await updateOwnChatMembership(prisma, user.uuid, input.chatId, hidden);
      return { success: true };
    }

    // Checked again in the same statement: reopened since it was read, somebody waits for help
    // in it once more.
    const { count } = await prisma.chatMembership.updateMany({
      where: {
        userId: user.uuid,
        chatId: input.chatId,
        chat: {
          OR: [{ status: { not: ChatStatus.OPEN } }, { archivedAt: { lte: new Date() } }],
        },
      },
      data: hidden,
    });
    if (count === 0) throw hideRefusal(chat.type);
    publishOwnChatListChange(user.uuid, input.chatId);
    return { success: true };
  });
