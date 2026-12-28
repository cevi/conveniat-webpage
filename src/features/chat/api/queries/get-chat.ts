import { isUserMemberOfChat } from '@/features/chat/api/checks/is-user-member-of-chat';
import { USER_RELEVANT_MESSAGE_EVENTS } from '@/features/chat/api/definitions';
import type { ChatDetails } from '@/features/chat/api/types';
import { formatCaseNumber } from '@/features/chat/api/utils/case-number-utils';
import {
  findDeletedQuotedMessageIds,
  visiblePayloadOf,
  withoutDeletedQuote,
} from '@/features/chat/api/utils/deleted-messages';
import { findCmsUserNames } from '@/features/chat/api/utils/find-cms-user-names';
import { getStatusFromMessageEvents } from '@/features/chat/api/utils/get-status-from-message-events';
import { resolveChatName } from '@/features/chat/api/utils/resolve-chat-name';
import { ONLINE_WINDOW_MS } from '@/features/chat/constants';
import { ChatType, MessageEventType } from '@/lib/prisma/enums';
import { trpcBaseProcedure } from '@/trpc/init';
import { profilePictureUrlOrUndefined } from '@/utils/profile-picture-url';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';

export const getChat = trpcBaseProcedure
  .input(z.object({ chatId: z.uuid() }))
  .query(async ({ input, ctx }): Promise<ChatDetails> => {
    const { chatId } = input;
    const { user, prisma } = ctx;

    const chat = await prisma.chat.findUnique({
      where: { uuid: chatId },
      include: {
        // a forum topic's posts come from the forum router, which knows who sees each one
        messages: {
          where: { parentId: null, forumPost: null },
          orderBy: { seq: 'desc' }, // Get newest messages first
          take: 25, // limit to the last 25 messages
          include: {
            messageEvents: {
              where: { type: { in: USER_RELEVANT_MESSAGE_EVENTS } },
              orderBy: { uuid: 'desc' },
            },
            contentVersions: {
              take: 1, // include only the latest content version
              orderBy: { revision: 'desc' },
            },
            sender: { select: { name: true } },
          },
        },
        // only the caller's own membership: an announcement channel has thousands
        chatMemberships: { where: { userId: user.uuid }, include: { user: true } },
      },
    });

    // A chat the user is not a member of answers exactly like one that does not exist, as in
    // `getChatMessages`: chat ids are not secret (a course hands out the id of its group chat
    // to everyone), so the id alone must not unlock the participants and the last messages.
    if (chat === null || !isUserMemberOfChat(user, chat.chatMemberships)) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: `Chat with ID ${chatId} not found or access denied`,
      });
    }

    const messages = chat.messages;
    // a forum topic's chat and a private conversation have no messages of their own, only the
    // threads of their posts, and the comment field of a post still reads the chat here
    const isForumChat = chat.type === ChatType.FORUM || chat.type === ChatType.FORUM_CONVERSATION;
    if (messages.length === 0 && !isForumChat) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: `No messages found in chat with ID ${chatId} `,
      });
    }

    // An announcement or a forum topic shows its members only themselves, every other chat all
    // of its members: both have the whole camp in them.
    const chatMemberships =
      chat.type === ChatType.ANNOUNCEMENT || chat.type === ChatType.FORUM
        ? chat.chatMemberships
        : await prisma.chatMembership.findMany({
            where: { chatId },
            include: { user: true },
          });

    const deletedQuotedIds = await findDeletedQuotedMessageIds(
      prisma,
      messages.map((message) => message.contentVersions[0]?.payload),
    );

    // Only a one-to-one chat is named after a person.
    const cmsUsersMap = await findCmsUserNames(
      chat.type === ChatType.ONE_TO_ONE ? chatMemberships.map((m) => m.userId) : [],
      { 'chat.id': chatId },
    );

    return {
      name: resolveChatName(
        chat.name,
        chatMemberships.map((membership) => {
          const cmsUser = cmsUsersMap.get(membership.user.uuid);
          return {
            name: membership.user.name,
            uuid: membership.user.uuid,
            fullName: cmsUser?.fullName,
            nickname: cmsUser?.nickname,
          };
        }),
        user,
        chat.type,
      ),
      id: chat.uuid,
      archivedAt: chat.archivedAt,
      createdAt: chat.createdAt,
      type: chat.type,
      status: chat.status,
      caseNumber: formatCaseNumber(chat.caseNumber),
      courseId: chat.courseId,
      courseType: chat.courseType,
      // Reverse to chronological order (we fetched in desc to get newest 25)
      messages: [...messages].reverse().map((message) => {
        const isReadByAdmin = chat.adminReadAt !== null && message.createdAt <= chat.adminReadAt;
        const { payload, quotedMessageDeleted } = withoutDeletedQuote(
          visiblePayloadOf(message),
          deletedQuotedIds,
        );
        return {
          id: message.uuid,
          createdAt: message.createdAt,
          messagePayload: payload,
          ...(message.deletedAt instanceof Date ? { deletedAt: message.deletedAt } : {}),
          ...(quotedMessageDeleted ? { quotedMessageDeleted } : {}),
          senderId: message.senderId ?? undefined,
          ...(message.sender?.name ? { senderName: message.sender.name } : {}),
          status: isReadByAdmin
            ? MessageEventType.READ
            : getStatusFromMessageEvents(message.messageEvents),
          type: message.type,
        };
      }),
      participants: chatMemberships.map((membership) => ({
        id: membership.user.uuid,
        name: membership.user.name,
        isOnline: membership.user.lastSeen > new Date(Date.now() - ONLINE_WINDOW_MS),
        chatPermission: membership.chatPermission,
        description: membership.user.description,
        pictureUrl: profilePictureUrlOrUndefined(
          membership.user.uuid,
          membership.user.profilePictureVersion,
        ),
      })),
      capabilities: chat.capabilities,
      description: chat.description,
      isHidden: chat.chatMemberships.some((m) => m.userId === user.uuid && m.hasDeleted),
    };
  });
