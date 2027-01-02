import { isUserMemberOfChat } from '@/features/chat/api/checks/is-user-member-of-chat';
import { USER_RELEVANT_MESSAGE_EVENTS } from '@/features/chat/api/definitions';
import type { ChatDetails } from '@/features/chat/api/types';
import { formatCaseNumber } from '@/features/chat/api/utils/case-number-utils';
import {
  findDeletedQuotedMessageIds,
  visiblePayloadOf,
  withoutDeletedQuote,
} from '@/features/chat/api/utils/deleted-messages';
import { type CmsUserName, findCmsUserNames } from '@/features/chat/api/utils/find-cms-user-names';
import { getStatusFromMessageEvents } from '@/features/chat/api/utils/get-status-from-message-events';
import { resolveChatName } from '@/features/chat/api/utils/resolve-chat-name';
import { senderFieldsOf } from '@/features/chat/api/utils/sender-fields';
import {
  areMembersHiddenFrom,
  visibleMembersWhere,
} from '@/features/chat/api/utils/visible-members';
import { ONLINE_WINDOW_MS } from '@/features/chat/constants';
import { ChatMembershipPermission, ChatType, MessageEventType } from '@/lib/prisma/enums';
import { trpcBaseProcedure } from '@/trpc/init';
import { accountLanguageOf } from '@/utils/account-language';
import { profilePictureUrlOrUndefined } from '@/utils/profile-picture-url';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';

/**
 * How many members beside the caller the header's member line may name before it counts the
 * rest off `memberCount`, the way a room summary names its heroes, see #2796.
 */
const HEROES = 5;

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
            sender: { select: { name: true, profilePictureVersion: true } },
          },
        },
        // only the caller's own membership: an announcement channel has thousands. `hasDeleted`
        // is the hide state of the chat for the caller, see `isHidden` below.
        chatMemberships: {
          where: { userId: user.uuid },
          select: { userId: true, chatPermission: true, hasDeleted: true },
        },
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

    // An announcement or a forum topic shows its members only themselves; both have the whole
    // camp in them. Every other chat sends a summary of them instead of the list: the details
    // screen pages the list itself, see `getChatMemberList`, and the header needs a few names
    // and a count, not everyone with their whole row.
    const showsMembers = chat.type !== ChatType.ANNOUNCEMENT && chat.type !== ChatType.FORUM;
    const isOneToOne = chat.type === ChatType.ONE_TO_ONE;

    const ownPermission = chat.chatMemberships.find(
      (membership) => membership.userId === user.uuid,
    )?.chatPermission;
    const membersHidden = areMembersHiddenFrom(chat, ownPermission);

    let memberCount: number | undefined;
    let owners: ChatDetails['owners'];
    let heroes: ChatDetails['heroes'];
    let partner: ChatDetails['partner'];

    if (showsMembers) {
      const [count, ownerRows, heroRows, partnerRow] = await Promise.all([
        prisma.chatMembership.count({ where: { chatId } }),
        prisma.chatMembership.findMany({
          where: { chatId, chatPermission: ChatMembershipPermission.OWNER },
          orderBy: { userId: 'asc' },
          select: { user: { select: { uuid: true, name: true } } },
        }),
        // a one-to-one chat names its partner in the header, there is no member line to fill
        isOneToOne
          ? []
          : prisma.chatMembership.findMany({
              where: {
                chatId,
                userId: { not: user.uuid },
                ...(membersHidden ? visibleMembersWhere(user.uuid) : {}),
              },
              orderBy: { userId: 'asc' },
              take: HEROES,
              select: { user: { select: { uuid: true, name: true } } },
            }),
        isOneToOne
          ? prisma.chatMembership.findFirst({
              where: { chatId, userId: { not: user.uuid } },
              select: {
                user: {
                  select: {
                    uuid: true,
                    name: true,
                    lastSeen: true,
                    profilePictureVersion: true,
                    locale: true,
                  },
                },
              },
            })
          : undefined,
      ]);
      memberCount = count;
      owners = ownerRows.map(({ user: owner }) => ({ id: owner.uuid, name: owner.name }));
      heroes = heroRows.map(({ user: hero }) => ({ id: hero.uuid, name: hero.name }));
      if (partnerRow !== null && partnerRow !== undefined) {
        partner = {
          id: partnerRow.user.uuid,
          name: partnerRow.user.name,
          isOnline: partnerRow.user.lastSeen > new Date(Date.now() - ONLINE_WINDOW_MS),
          pictureUrl: profilePictureUrlOrUndefined(
            partnerRow.user.uuid,
            partnerRow.user.profilePictureVersion,
          ),
          language: accountLanguageOf(partnerRow.user.locale),
        };
      }
    }

    const deletedQuotedIds = await findDeletedQuotedMessageIds(
      prisma,
      messages.map((message) => message.contentVersions[0]?.payload),
    );

    // Only a one-to-one chat is named after a person, after its partner.
    const cmsUsersMap =
      partner === undefined
        ? new Map<string, CmsUserName>()
        : await findCmsUserNames([partner.id], { 'chat.id': chatId });

    return {
      name: resolveChatName(
        chat.name,
        partner === undefined
          ? []
          : [
              {
                name: partner.name,
                uuid: partner.id,
                fullName: cmsUsersMap.get(partner.id)?.fullName,
                nickname: cmsUsersMap.get(partner.id)?.nickname,
              },
            ],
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
          ...senderFieldsOf(message.senderId, message.sender),
          status: isReadByAdmin
            ? MessageEventType.READ
            : getStatusFromMessageEvents(message.messageEvents),
          type: message.type,
        };
      }),
      self: {
        chatPermission: ownPermission ?? ChatMembershipPermission.MEMBER,
      },
      ...(membersHidden ? { membersHidden } : {}),
      ...(memberCount === undefined ? {} : { memberCount }),
      ...(owners === undefined ? {} : { owners }),
      ...(heroes === undefined ? {} : { heroes }),
      ...(partner === undefined ? {} : { partner }),
      capabilities: chat.capabilities,
      description: chat.description,
      isHidden: chat.chatMemberships.some((m) => m.userId === user.uuid && m.hasDeleted),
    };
  });
