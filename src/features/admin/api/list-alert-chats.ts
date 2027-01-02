import { alertReaderProcedure } from '@/features/admin/api/alert-procedures';
// eslint-disable-next-line import/no-restricted-paths
import { formatCaseNumber } from '@/features/chat/api/utils/case-number-utils';
// eslint-disable-next-line import/no-restricted-paths
import { describeAlert } from '@/features/chat/api/utils/describe-alert';
// eslint-disable-next-line import/no-restricted-paths
import { findLastMessages } from '@/features/chat/api/utils/find-last-messages';
// eslint-disable-next-line import/no-restricted-paths
import { getMessagePreviewText } from '@/features/chat/api/utils/get-message-preview-text';
// eslint-disable-next-line import/no-restricted-paths
import type { ChatWithMessagePreview } from '@/features/chat/types/api-dto-types';
import { getStatusFromMessageEvents, isChatArchived, SYSTEM_SENDER_ID } from '@/lib/chat-shared';
import type { Prisma } from '@/lib/prisma/client';
import {
  ChatMembershipPermission,
  ChatStatus,
  ChatType,
  MessageEventType,
  MessageType,
} from '@/lib/prisma/enums';
import { z } from 'zod';

/**
 * The messages `describeAlert` reads. What people write in the chat is not among them, so their
 * number does not grow with the conversation.
 */
const DESCRIBING_MESSAGE_TYPES: MessageType[] = [
  MessageType.SYSTEM_MSG,
  MessageType.LOCATION_MSG,
  MessageType.ALERT_QUESTION,
];

/** The emergency alerts with their last message and where they were raised, latest first. */
export const listAlertChats = alertReaderProcedure
  .input(
    z
      .object({
        status: z.enum(ChatStatus).optional(),
        search: z.string().optional(),
        includeId: z.uuid().optional(),
      })
      .optional(),
  )
  .query(async ({ ctx, input }): Promise<ChatWithMessagePreview[]> => {
    const { prisma, user } = ctx;

    const filters: Prisma.ChatWhereInput[] = [{ type: ChatType.EMERGENCY }];

    if (input?.status) {
      filters.push({ status: input.status });
    }

    if (input?.search) {
      const search = input.search;
      filters.push({
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { description: { contains: search, mode: 'insensitive' } },
          {
            chatMemberships: {
              some: {
                user: {
                  name: { contains: search, mode: 'insensitive' },
                },
              },
            },
          },
          {
            messages: {
              some: {
                contentVersions: {
                  some: {
                    payload: {
                      path: ['en'],
                      string_contains: search,
                    },
                  },
                },
              },
            },
          },
          {
            messages: {
              some: {
                contentVersions: {
                  some: {
                    payload: {
                      path: ['de'],
                      string_contains: search,
                    },
                  },
                },
              },
            },
          },
        ],
      });
    }

    const whereClause: Prisma.ChatWhereInput = input?.includeId
      ? {
          // The selected chat stays listed whatever the status and search filter say, but
          // only if it is an alert: any other chat would come with its messages.
          OR: [{ AND: filters }, { uuid: input.includeId, type: ChatType.EMERGENCY }],
        }
      : { AND: filters };

    const chats = await prisma.chat.findMany({
      where: whereClause,
      orderBy: { lastUpdate: 'desc' },
    });
    if (chats.length === 0) return [];

    // Everybody who watches the alerts refetches this list on every event of one, so it must not
    // read the whole conversations.
    const chatIds = chats.map((chat) => chat.uuid);
    const [lastMessages, messageCounts, unreadCounts, describingMessages] = await Promise.all([
      findLastMessages(prisma, chats),
      prisma.message.groupBy({
        by: ['chatId'],
        where: { chatId: { in: chatIds } },
        _count: { _all: true },
      }),
      prisma.message.groupBy({
        by: ['chatId'],
        where: {
          AND: [
            {
              OR: chats.map((chat) => ({
                chatId: chat.uuid,
                ...(chat.adminReadAt !== null && { createdAt: { gt: chat.adminReadAt } }),
              })),
            },
            // a system message has no sender, which `not` alone would leave out
            { OR: [{ senderId: null }, { senderId: { not: user.uuid } }] },
          ],
          messageEvents: { none: { type: MessageEventType.READ } },
        },
        _count: { _all: true },
      }),
      prisma.message.findMany({
        where: { chatId: { in: chatIds }, type: { in: DESCRIBING_MESSAGE_TYPES } },
        orderBy: { seq: 'asc' },
        select: {
          chatId: true,
          type: true,
          deletedAt: true,
          contentVersions: { take: 1, orderBy: { revision: 'desc' }, select: { payload: true } },
        },
      }),
    ]);
    const messageCountByChat = new Map(messageCounts.map((row) => [row.chatId, row._count._all]));
    const unreadCountByChat = new Map(unreadCounts.map((row) => [row.chatId, row._count._all]));
    const describingMessagesByChat = Map.groupBy(describingMessages, (message) => message.chatId);

    return chats.map((chat): ChatWithMessagePreview => {
      const lastMessage = lastMessages.get(chat.uuid);

      return {
        id: chat.uuid,
        name: chat.name,
        description: chat.description,
        status: chat.status,
        isArchived: isChatArchived(chat),
        chatType: chat.type,
        caseNumber: formatCaseNumber(chat.caseNumber),
        lastUpdate: chat.lastUpdate,
        unreadCount: unreadCountByChat.get(chat.uuid) ?? 0,
        messageCount: messageCountByChat.get(chat.uuid) ?? 0,
        lastMessage:
          lastMessage === undefined
            ? {
                id: 'unknown',
                createdAt: chat.lastUpdate,
                messagePreview: 'No messages',
                senderId: SYSTEM_SENDER_ID,
                status: MessageEventType.CREATED,
              }
            : {
                id: lastMessage.uuid,
                createdAt: lastMessage.createdAt,
                messagePreview: getMessagePreviewText(lastMessage),
                senderId: lastMessage.senderId ?? SYSTEM_SENDER_ID,
                status: getStatusFromMessageEvents(lastMessage.messageEvents),
              },
        userChatPermission: ChatMembershipPermission.ADMIN,
        ...(lastMessage !== undefined && {
          alert: describeAlert(chat.createdAt, describingMessagesByChat.get(chat.uuid) ?? []),
        }),
      };
    });
  });
