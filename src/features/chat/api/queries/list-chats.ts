import { formatCaseNumber } from '@/features/chat/api/utils/case-number-utils';
import { findCmsUserNames } from '@/features/chat/api/utils/find-cms-user-names';
import { describeMessagePreview } from '@/features/chat/api/utils/get-message-preview-text';
import { resolveChatName } from '@/features/chat/api/utils/resolve-chat-name';
import type { ChatWithMessagePreview } from '@/features/chat/types/api-dto-types';
import {
  LARGE_CHAT_THRESHOLD,
  SYSTEM_SENDER_ID,
  USER_RELEVANT_MESSAGE_EVENTS,
  getStatusFromMessageEvents,
  isChatArchived,
} from '@/lib/chat-shared';
import type { Prisma } from '@/lib/prisma/client';
import { ChatType, MessageEventType, MessageType } from '@/lib/prisma/enums';
import { type Context, trpcBaseProcedure } from '@/trpc/init';
import type { HitobitoNextAuthUser } from '@/types/hitobito-next-auth-user';
import type { StaticTranslationString } from '@/types/types';
import { profilePictureUrlOrUndefined } from '@/utils/profile-picture-url';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';

/**
 * What {@link fetchChatListForUser} reads of a chat's last message: the sender's name for the
 * preview, the events its ticks read and the newest content version's payload.
 */
const lastMessageInclude = {
  sender: { select: { name: true } },
  messageEvents: {
    where: { type: { in: USER_RELEVANT_MESSAGE_EVENTS } },
    orderBy: { uuid: 'desc' },
  },
  contentVersions: {
    take: 1, // include only the latest content version
    orderBy: { revision: 'desc' },
  },
} satisfies Prisma.MessageInclude;

type LastMessageRow = Prisma.MessageGetPayload<{ include: typeof lastMessageInclude }>;

/**
 * Puts the chats pinned for everyone first, then the ones the caller pinned, the latest pin
 * first, then the rest. Within the first and the last group the chats keep the order they
 * came in, most recent first.
 */
const sortChatList = <T extends { pinned: boolean; membership: { pinnedAt: Date | null } }>(
  chats: T[],
): T[] => {
  const ownPinTime = (chat: T): number =>
    chat.pinned ? 0 : (chat.membership.pinnedAt?.getTime() ?? 0);
  const rank = (chat: T): number => {
    if (chat.pinned) return 0;
    return chat.membership.pinnedAt === null ? 2 : 1;
  };
  return chats.toSorted((a, b) => {
    const byRank = rank(a) - rank(b);
    return byRank === 0 ? ownPinTime(b) - ownPinTime(a) : byRank;
  });
};

/**
 * The chats of a user: those in their list, or with `hasDeleted` those they hid from it.
 *
 * Every open client refetches this list when its stream resyncs, so its cost must not grow with
 * the size of the chats in it: it reads the caller's own membership and a member count per chat,
 * the last message of each chat in one query over `(chatId, seq)`, and other members only for
 * one-to-one chats, which are named after the other person. It runs outside a transaction because
 * it only reads, and a transaction would hold its pooled connection across every query and the
 * Payload lookup.
 */
const fetchChatListForUser = async (
  prisma: Context['prisma'],
  user: HitobitoNextAuthUser,
  hasDeleted: boolean,
): Promise<ChatWithMessagePreview[]> => {
  const prismaUser = await prisma.user.findUnique({
    where: { uuid: user.uuid },
    select: { uuid: true },
  });

  if (prismaUser === null) {
    throw new TRPCError({
      code: 'UNAUTHORIZED',
      message: `User with UUID ${user.uuid} not found in the database`,
    });
  }

  const memberships = await prisma.chatMembership.findMany({
    // a forum topic has its own pages; as a chat, every post would read as a message. A
    // private conversation is listed once its post is written, and opens on the forum's page.
    // Its author deleting the post, which they may only while nobody answered, takes the
    // conversation with it; a post the Kernteam deleted stays, as its placeholder says why
    where: {
      userId: prismaUser.uuid,
      hasDeleted,
      chat: {
        type: { not: ChatType.FORUM },
        OR: [
          { type: { not: ChatType.FORUM_CONVERSATION } },
          {
            forumPosts: {
              some: {
                message: {
                  OR: [{ deletedAt: null }, { forumRemoval: { is: { kind: 'DELETED' } } }],
                },
              },
            },
          },
        ],
      },
    },
    select: {
      lastReadSeq: true,
      chatPermission: true,
      pinnedAt: true,
      mutedAt: true,
      markedUnread: true,
      chat: {
        include: {
          forumPosts: { select: { messageId: true }, take: 1 },
        },
      },
    },
    orderBy: { chat: { lastUpdate: 'desc' } },
  });
  const _chats = sortChatList(
    memberships.map(({ chat, ...membership }) => ({ ...chat, membership })),
  );

  // 1. Prepare unread count conditions for all chats and fetch them in a single batch groupBy query
  const unreadCountMap = new Map<string, number>();
  const messageCountMap = new Map<string, number>();
  const memberCountMap = new Map<string, number>();
  const lastMessageMap = new Map<string, LastMessageRow>();

  if (_chats.length > 0) {
    const unreadQueries = _chats
      .map((chat) => {
        const lastReadSeq = chat.membership.lastReadSeq;

        const innerConditions: Prisma.MessageWhereInput[] = [
          // the chat itself counts from the read marker
          { parentId: null, ...(lastReadSeq === null ? {} : { seq: { gt: lastReadSeq } }) },
          // thread replies are marked read one by one, see `markThreadAsRead`
          {
            parentId: { not: null },
            messageEvents: { none: { type: 'READ', userId: prismaUser.uuid } },
          },
        ];

        const baseCondition: Prisma.MessageWhereInput = {
          chatId: chat.uuid,
          // a deleted message has nothing left to read
          deletedAt: null,
          AND: [
            {
              OR: [
                { senderId: { not: prismaUser.uuid } },
                { senderId: null },
                { type: MessageType.SYSTEM_MSG },
              ],
            },
            {
              OR: innerConditions,
            },
          ],
        };

        return baseCondition;
      })
      .filter(Boolean);

    // Grouped over the chats of the list rather than a `_count` of the relations: Prisma 7
    // joins a relation count against a count over the whole table, see
    // https://github.com/prisma/orm/issues/23669, while `chatId IN (…)` reads only these chats.
    const chatIds = _chats.map((chat) => chat.uuid);
    const [unreadCounts, messageCounts, memberCounts, lastMessages] = await Promise.all([
      unreadQueries.length > 0
        ? prisma.message.groupBy({
            by: ['chatId'],
            where: {
              OR: unreadQueries,
            },
            _count: {
              uuid: true,
            },
          })
        : [],
      prisma.message.groupBy({
        by: ['chatId'],
        where: { chatId: { in: chatIds } },
        _count: { _all: true },
      }),
      prisma.chatMembership.groupBy({
        by: ['chatId'],
        where: { chatId: { in: chatIds } },
        _count: { _all: true },
      }),
      // The message whose `seq` the chat's `lastMessageSeq` names, one per chat: `(chatId, seq)`
      // is unique, so this reads exactly that row. A nested `take: 1` include would read every
      // message of every chat and keep one per chat in memory instead, see #2791. A chat without
      // a message (`lastMessageSeq = 0`) matches nothing, as its empty relation did.
      prisma.message.findMany({
        where: {
          OR: _chats.map((chat) => ({ chatId: chat.uuid, seq: chat.lastMessageSeq })),
        },
        include: lastMessageInclude,
      }),
    ]);

    for (const item of unreadCounts) {
      unreadCountMap.set(item.chatId, item._count.uuid);
    }
    for (const item of messageCounts) messageCountMap.set(item.chatId, item._count._all);
    for (const item of memberCounts) memberCountMap.set(item.chatId, item._count._all);
    for (const message of lastMessages) lastMessageMap.set(message.chatId, message);

    // `lastMessageSeq` only goes up, so it names no row once the newest message is removed from
    // the database, as unpublishing an announcement does. Such a chat ends in the newest message
    // it still holds, read one row per chat.
    const endingInRemovedMessage = _chats.filter(
      (chat) => !lastMessageMap.has(chat.uuid) && messageCountMap.has(chat.uuid),
    );
    const remainingMessages = await Promise.all(
      endingInRemovedMessage.map((chat) =>
        prisma.message.findFirst({
          where: { chatId: chat.uuid },
          orderBy: { seq: 'desc' },
          include: lastMessageInclude,
        }),
      ),
    );
    for (const message of remainingMessages) {
      if (message !== null) lastMessageMap.set(message.chatId, message);
    }
  }

  // One-to-one chats are named after, and show the picture of, the other person.
  const oneToOneChatIds = _chats
    .filter((chat) => chat.type === ChatType.ONE_TO_ONE)
    .map((chat) => chat.uuid);
  const partnerMemberships =
    oneToOneChatIds.length > 0
      ? await prisma.chatMembership.findMany({
          where: { chatId: { in: oneToOneChatIds }, userId: { not: prismaUser.uuid } },
          select: {
            chatId: true,
            user: { select: { uuid: true, name: true, profilePictureVersion: true } },
          },
        })
      : [];
  const partnerMap = new Map(
    partnerMemberships.map((membership) => [membership.chatId, membership.user]),
  );
  const cmsUsersMap = await findCmsUserNames(partnerMemberships.map((m) => m.user.uuid));

  // 2. Map retrieved chats synchronously to their DTO representation
  return _chats.map((chat): ChatWithMessagePreview => {
    const lastMessage = lastMessageMap.get(chat.uuid);

    const fallbackPreview: StaticTranslationString = {
      de: 'Neuer Chat erstellt',
      en: 'New Chat created',
      fr: 'Nouveau chat créé',
    };

    const preview = lastMessage
      ? describeMessagePreview(lastMessage)
      : { messagePreview: fallbackPreview };

    const partnerUser = partnerMap.get(chat.uuid);
    const isLarge = (memberCountMap.get(chat.uuid) ?? 0) >= LARGE_CHAT_THRESHOLD;

    const rawCount = unreadCountMap.get(chat.uuid) ?? 0;
    const messageUnreadCount = isLarge && rawCount > 0 ? 1 : rawCount;
    // a chat the user marked unread counts as one unread message until they open it
    const unreadCount =
      chat.membership.markedUnread && messageUnreadCount === 0 ? 1 : messageUnreadCount;
    const isPinnedByMe = chat.membership.pinnedAt !== null;

    return {
      unreadCount,
      lastUpdate: chat.lastUpdate,
      lastMessageSeq: chat.lastMessageSeq,
      contentChangeSeq: chat.contentChangeSeq,
      name: resolveChatName(
        chat.name,
        partnerUser === undefined
          ? []
          : [
              {
                name: partnerUser.name,
                uuid: partnerUser.uuid,
                fullName: cmsUsersMap.get(partnerUser.uuid)?.fullName,
                nickname: cmsUsersMap.get(partnerUser.uuid)?.nickname,
              },
            ],
        user,
        chat.type,
      ),
      description: chat.description,
      status: chat.status,
      chatType: chat.type,
      caseNumber: formatCaseNumber(chat.caseNumber),
      id: chat.uuid,
      ...(chat.type === ChatType.FORUM_CONVERSATION && chat.forumPosts[0] !== undefined
        ? { forumPostId: chat.forumPosts[0].messageId }
        : {}),
      messageCount: messageCountMap.get(chat.uuid) ?? 0,
      isLarge,
      isPinned: chat.pinned || isPinnedByMe,
      isPinnedForEveryone: chat.pinned,
      isPinnedByMe,
      isMuted: chat.membership.mutedAt !== null,
      isMarkedUnread: chat.membership.markedUnread,
      lastMessage: {
        id: lastMessage?.uuid ?? chat.uuid,
        createdAt: chat.lastUpdate,
        ...preview,
        senderId: lastMessage?.senderId ?? SYSTEM_SENDER_ID,
        ...(typeof lastMessage?.sender?.name === 'string' && lastMessage.sender.name !== ''
          ? { senderName: lastMessage.sender.name }
          : {}),
        status: lastMessage
          ? getStatusFromMessageEvents(lastMessage.messageEvents)
          : MessageEventType.STORED,
      },
      userChatPermission: chat.membership.chatPermission,
      isArchived: isChatArchived(chat),
      ...(chat.type === ChatType.ONE_TO_ONE && partnerUser !== undefined
        ? {
            partner: {
              userId: partnerUser.uuid,
              pictureUrl: profilePictureUrlOrUndefined(
                partnerUser.uuid,
                partnerUser.profilePictureVersion,
              ),
            },
          }
        : {}),
    };
  });
};

/** The chat list of the caller, without the chats they hid. */
export const getChatList = trpcBaseProcedure
  .input(z.object({}))
  .query(({ ctx }) => fetchChatListForUser(ctx.prisma, ctx.user, false));

/** The chats the caller hid from their list, see `hideChat`. */
export const getHiddenChatList = trpcBaseProcedure
  .input(z.object({}))
  .query(({ ctx }) => fetchChatListForUser(ctx.prisma, ctx.user, true));
