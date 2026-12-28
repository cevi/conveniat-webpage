import { isUserMemberOfChat } from '@/features/chat/api/checks/is-user-member-of-chat';
import { chatChangeLimit } from '@/features/chat/api/checks/limit-chat-changes';
import { findChatByUuid } from '@/features/chat/api/database-interactions/find-chat-by-uuid';
import { bumpChatContentChangeSeq } from '@/features/chat/api/utils/bump-chat-content-seq';
import { publishMembershipRevoked } from '@/lib/db/publish-membership-revoked';
import { ChatMembershipPermission, ChatType } from '@/lib/prisma/enums';
import { invariantError } from '@/trpc/error-formatter';
import { trpcBaseProcedure } from '@/trpc/init';
import { databaseTransactionWrapper } from '@/trpc/middleware/database-transaction-wrapper';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';

const removeParticipantSchema = z.object({
  chatId: z.string(),
  participantId: z.string(),
});

export const removeParticipant = trpcBaseProcedure
  .input(removeParticipantSchema)
  .use(chatChangeLimit)
  .use(databaseTransactionWrapper)
  .mutation(async ({ input, ctx }) => {
    const { prisma, user } = ctx;
    const { chatId, participantId } = input;

    const chat = await findChatByUuid(chatId, prisma);

    // Validate that the user is a member of the chat
    if (!isUserMemberOfChat(user, chat.chatMemberships)) {
      throw new TRPCError({
        code: 'FORBIDDEN',
        message: 'You are not a member of this chat.',
      });
    }

    // the creator owns a private chat, but it is no less the other person's; our client offers
    // removing somebody only in a group
    if (chat.type === ChatType.ONE_TO_ONE) {
      throw invariantError('BAD_REQUEST', 'Cannot remove a member from a one-to-one chat.');
    }

    // check if user is ADMIN or OWNER of the chat
    const userMembership = chat.chatMemberships.find(
      (membership) => membership.userId === user.uuid,
    );

    const permissionsWhichAllowRemoving: ChatMembershipPermission[] = [
      ChatMembershipPermission.OWNER,
      ChatMembershipPermission.ADMIN,
    ];

    if (!userMembership || !permissionsWhichAllowRemoving.includes(userMembership.chatPermission)) {
      throw new TRPCError({
        code: 'FORBIDDEN',
        message: 'You do not have permission to remove participants from this chat.',
      });
    }

    // Check if the target participant exists in the chat
    const targetMember = chat.chatMemberships.find((m) => m.userId === participantId);
    if (!targetMember) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'User is not a member of this chat.',
      });
    }

    // Cannot remove the chat owner
    if (targetMember.chatPermission === ChatMembershipPermission.OWNER) {
      throw new TRPCError({
        code: 'FORBIDDEN',
        message: 'Cannot remove the chat owner.',
      });
    }

    // A second tap that crossed the first read the membership before it was gone. The member is
    // out either way, and the first call already ended their subscription.
    const { count } = await prisma.chatMembership.deleteMany({
      where: { chatId: chat.uuid, userId: participantId },
    });
    if (count === 0) return { success: true };
    // no system message marks the removal, so the counter is what a resync of the chat sees,
    // see `Chat.contentChangeSeq`
    await bumpChatContentChangeSeq(prisma, chat.uuid);

    // Ends the removed user's live subscription to the chat on every device, see the SSE route.
    ctx.afterTransactionCommit(() => {
      void publishMembershipRevoked(participantId, chat.uuid, user.uuid);
    });

    return { success: true };
  });
