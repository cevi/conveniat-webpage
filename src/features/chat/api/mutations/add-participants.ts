import { chatError } from '@/features/chat/api/chat-errors';
import { assertChatNotArchived } from '@/features/chat/api/checks/assert-can-write-in-chat';
import { assertContactable } from '@/features/chat/api/checks/assert-contactable';
import { assertGroupSize } from '@/features/chat/api/checks/assert-group-size';
import { isUserMemberOfChat } from '@/features/chat/api/checks/is-user-member-of-chat';
import { findChatByUuid } from '@/features/chat/api/database-interactions/find-chat-by-uuid';
import { bumpChatContentChangeSeq } from '@/features/chat/api/utils/bump-chat-content-seq';
import { chatPubSub } from '@/lib/db/chat-pubsub';
import { unhideMembershipForUser } from '@/lib/db/unhide-chat-memberships';
import { ChatMembershipPermission, ChatType } from '@/lib/prisma/enums';
import { trpcBaseProcedure } from '@/trpc/init';
import { databaseTransactionWrapper } from '@/trpc/middleware/database-transaction-wrapper';
import { createLogger } from '@/utils/server-logger';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';

const logger = createLogger('chat:mutations');

const addParticipantsSchema = z.object({
  chatId: z.string(),
  participantIds: z.array(z.string()),
});

export const addParticipants = trpcBaseProcedure
  .input(addParticipantsSchema)
  .use(databaseTransactionWrapper)
  .mutation(async ({ input, ctx }) => {
    const { prisma, user } = ctx;
    const { chatId, participantIds } = input;

    const chat = await findChatByUuid(chatId, prisma);

    // Validate that the user is a member of the chat
    if (!isUserMemberOfChat(user, chat.chatMemberships)) {
      throw new TRPCError({
        code: 'FORBIDDEN',
        message: 'You are not a member of this chat.',
      });
    }

    assertChatNotArchived(chat);

    // A private chat is looked up by its two members, see `findOrCreatePrivateChat`. A third
    // one would turn it into an unnamed group that neither side can find again.
    if (chat.type === ChatType.ONE_TO_ONE) {
      throw chatError('BAD_REQUEST', 'privateChat');
    }

    // check if user is ADMIN or OWNER of the chat
    const userMembership = chat.chatMemberships.find(
      (membership) => membership.userId === user.uuid,
    );

    const permissionsWhichAllowAdding: ChatMembershipPermission[] = [
      ChatMembershipPermission.OWNER,
      ChatMembershipPermission.ADMIN,
    ];

    if (!userMembership || !permissionsWhichAllowAdding.includes(userMembership.chatPermission)) {
      throw new TRPCError({
        code: 'FORBIDDEN',
        message: 'You do not have permission to add participants to this chat.',
      });
    }

    // Add participants
    // Filter out already existing members to avoid unique constraint errors if any
    const existingMemberIds = new Set(chat.chatMemberships.map((m) => m.userId));
    const newParticipantIds = [...new Set(participantIds)].filter(
      (id) => !existingMemberIds.has(id),
    );

    await assertContactable({ prisma, userId: user.uuid, userIds: newParticipantIds });

    if (chat.type === ChatType.GROUP) {
      await assertGroupSize(chat.chatMemberships.length + newParticipantIds.length);
    }

    // somebody who hid the chat looks missing to nobody but themselves; adding them brings it back
    const hiddenMembers = chat.chatMemberships.filter(
      (membership) => membership.hasDeleted && participantIds.includes(membership.userId),
    );
    for (const { userId } of hiddenMembers) {
      await unhideMembershipForUser({
        prisma,
        chatId: chat.uuid,
        userId,
        actorId: user.uuid,
        afterCommit: ctx.afterTransactionCommit,
      });
    }

    if (newParticipantIds.length > 0) {
      await prisma.chatMembership.createMany({
        data: newParticipantIds.map((userId) => ({
          chatId: chat.uuid,
          userId,
          chatPermission: ChatMembershipPermission.MEMBER,
        })),
        skipDuplicates: true,
      });
      // no system message marks the addition, so the counter is what a resync of the chat
      // sees, see `Chat.contentChangeSeq`
      await bumpChatContentChangeSeq(prisma, chat.uuid);

      // Announce the chat on each added user's personal channel: their SSE
      // connections are not subscribed to this chat, so without this their open
      // chat overviews would only show the chat after a reload. Deferred until
      // after the transaction commits so the refetch it triggers cannot read
      // the pre-membership state.
      ctx.afterTransactionCommit(() => {
        for (const userId of newParticipantIds) {
          chatPubSub
            .publish(userId, {
              type: 'new_chat',
              chatId: chat.uuid,
              senderId: user.uuid,
            })
            .catch((error: unknown) => {
              logger.error('Failed to publish the new_chat event to an added participant', {
                error,
                'chat.id': chat.uuid,
                'user.id': userId,
              });
            });
        }
      });
    }

    return { success: true };
  });
