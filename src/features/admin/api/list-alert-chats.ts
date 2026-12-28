import { alertReaderProcedure } from '@/features/admin/api/alert-procedures';
// eslint-disable-next-line import/no-restricted-paths
import { formatCaseNumber } from '@/features/chat/api/utils/case-number-utils';
// eslint-disable-next-line import/no-restricted-paths
import { describeAlert } from '@/features/chat/api/utils/describe-alert';
// eslint-disable-next-line import/no-restricted-paths
import { getMessagePreviewText } from '@/features/chat/api/utils/get-message-preview-text';
// eslint-disable-next-line import/no-restricted-paths
import { resolveChatName } from '@/features/chat/api/utils/resolve-chat-name';
// eslint-disable-next-line import/no-restricted-paths
import type { ChatWithMessagePreview } from '@/features/chat/types/api-dto-types';
import {
  getStatusFromMessageEvents,
  isChatArchived,
  SYSTEM_SENDER_ID,
  USER_RELEVANT_MESSAGE_EVENTS,
} from '@/lib/chat-shared';
import type { Prisma } from '@/lib/prisma/client';
import {
  ChatMembershipPermission,
  ChatStatus,
  ChatType,
  MessageEventType,
} from '@/lib/prisma/enums';
import { z } from 'zod';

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
      include: {
        chatMemberships: {
          include: {
            user: { select: { name: true, uuid: true } },
          },
        },
        messages: {
          orderBy: { seq: 'asc' },
          include: {
            messageEvents: {
              where: { type: { in: USER_RELEVANT_MESSAGE_EVENTS } },
              orderBy: { uuid: 'desc' },
            },
            contentVersions: {
              take: 1, // include only the latest content version
              orderBy: { revision: 'desc' },
            },
          },
        },
      },
      orderBy: { lastUpdate: 'desc' },
    });

    return chats.map((chat): ChatWithMessagePreview => {
      const messages = chat.messages.sort(
        (m1, m2) => m1.createdAt.getTime() - m2.createdAt.getTime(),
      );
      const lastMessage = messages.at(-1);

      if (lastMessage === undefined) {
        return {
          id: chat.uuid,
          name: resolveChatName(
            chat.name,
            chat.chatMemberships.map((membership) => ({
              name: membership.user.name,
              uuid: membership.userId,
            })),
            user,
            chat.type,
          ),
          description: chat.description,
          status: chat.status,
          isArchived: isChatArchived(chat),
          chatType: chat.type,
          caseNumber: formatCaseNumber(chat.caseNumber),
          lastUpdate: chat.lastUpdate,
          unreadCount: 0,
          messageCount: chat.messages.length,
          lastMessage: {
            id: 'unknown',
            createdAt: chat.lastUpdate,
            messagePreview: 'No messages',
            senderId: SYSTEM_SENDER_ID,
            status: MessageEventType.CREATED,
          },
          userChatPermission: ChatMembershipPermission.ADMIN,
        };
      }

      return {
        unreadCount: messages
          .filter((message) => message.senderId !== user.uuid)
          .filter((message) => {
            const lastRead = chat.adminReadAt ? chat.adminReadAt.getTime() : 0;
            return message.createdAt.getTime() > lastRead;
          })
          .filter(
            (message) =>
              !message.messageEvents.some((event) => event.type === MessageEventType.READ),
          ).length,
        lastUpdate: chat.lastUpdate,
        name: resolveChatName(
          chat.name,
          chat.chatMemberships.map((membership) => ({
            name: membership.user.name,
            uuid: membership.userId,
          })),
          user,
          chat.type,
        ),
        description: chat.description,
        status: chat.status,
        isArchived: isChatArchived(chat),
        chatType: chat.type,
        caseNumber: formatCaseNumber(chat.caseNumber),
        id: chat.uuid,
        messageCount: chat.messages.length,
        lastMessage: {
          id: lastMessage.uuid,
          createdAt: lastMessage.createdAt,
          messagePreview: getMessagePreviewText(lastMessage),
          senderId: lastMessage.senderId ?? SYSTEM_SENDER_ID,
          status: getStatusFromMessageEvents(lastMessage.messageEvents),
        },
        userChatPermission: ChatMembershipPermission.ADMIN,
        alert: describeAlert(chat.createdAt, messages),
      };
    });
  });
