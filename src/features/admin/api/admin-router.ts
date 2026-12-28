import { openPrivateChat } from '@/features/admin/api/open-private-chat';
import { isHelpChatType } from '@/lib/chat-action-permissions';
import { imageSentText } from '@/lib/chat-images';
import {
  getStatusFromMessageEvents,
  isChatArchived,
  SYSTEM_SENDER_ID,
  USER_RELEVANT_MESSAGE_EVENTS,
} from '@/lib/chat-shared';
// eslint-disable-next-line import/no-restricted-paths
import { formatCaseNumber } from '@/features/chat/api/utils/case-number-utils';
// eslint-disable-next-line import/no-restricted-paths
import { describeAlert } from '@/features/chat/api/utils/describe-alert';
// eslint-disable-next-line import/no-restricted-paths
import { getMessagePreviewText } from '@/features/chat/api/utils/get-message-preview-text';
// eslint-disable-next-line import/no-restricted-paths
import { getJoinGroupMessagePayload } from '@/features/chat/api/utils/system-message-helpers';
// eslint-disable-next-line import/no-restricted-paths
import { resolveChatName } from '@/features/chat/api/utils/resolve-chat-name';
import {
  unhideAllMemberships,
  unhideMembershipsOnNewMessage,
} from '@/lib/db/unhide-chat-memberships';
import { sendNotification } from '@/lib/push/send-notification';
// eslint-disable-next-line import/no-restricted-paths
import type { ChatWithMessagePreview } from '@/features/chat/types/api-dto-types';
import {
  getRoleGroupIds,
  hasAccessToThisUser,
  isRole,
  Roles,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import {
  describeHoefe,
  getHofDirectory,
} from '@/features/payload-cms/payload-cms/utils/hof-directory';
import { toHofIds } from '@/features/payload-cms/payload-cms/utils/hof-membership';
import {
  canManageChatOfType,
  canOverseeAllChats,
  PRIVATE_CHAT_TYPES,
} from '@/lib/chat-admin-access';
import { createChatImageUploadUrl } from '@/lib/chat-image-upload';
import { chatImageUploadInputSchema } from '@/lib/chat-images';
import { chatPubSub } from '@/lib/db/chat-pubsub';
import type { Prisma } from '@/lib/prisma/client';
import {
  ChatCapability,
  ChatMembershipPermission,
  ChatStatus,
  ChatType,
  MessageEventType,
  MessageType,
  PushNotificationKind,
} from '@/lib/prisma/enums';
import {
  type Context,
  createTRPCRouter,
  trpcBaseProcedure,
  trpcFullAdminProcedure,
} from '@/trpc/init';
import { formatUserFullName } from '@/utils/format-user-name';
import { createLogger } from '@/utils/server-logger';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';

const logger = createLogger('admin:router');

const adminProcedure = trpcBaseProcedure.use(async ({ ctx, next }) => {
  const hasAccess = hasAccessToThisUser({
    user: ctx.user,
    requiredRoles: [Roles.FullAdmin, Roles.WebCoreTeam],
  });
  if (!hasAccess) {
    throw new TRPCError({ code: 'FORBIDDEN' });
  }
  return next({ ctx });
});

/** Refuses a call about a chat that is not there, or of a type the caller may not reach. */
const assertReachableChat = async (
  { prisma, user }: Pick<Context, 'prisma'> & { user: { uuid: string; group_ids?: number[] } },
  chatId: string,
  path: string,
  mayReach: typeof canManageChatOfType,
): Promise<void> => {
  const chat = await prisma.chat.findUnique({ where: { uuid: chatId }, select: { type: true } });
  if (!chat) throw new TRPCError({ code: 'NOT_FOUND', message: 'Chat not found' });
  if (mayReach(user, chat.type)) return;
  logger.warn('Admin chat access rejected: chat is outside the support desk', {
    'chat.id': chatId,
    'chat.type': chat.type,
    'user.id': user.uuid,
    'trpc.path': path,
  });
  throw new TRPCError({ code: 'FORBIDDEN' });
};

/**
 * For everything that reads a chat, writes into it or adds somebody to it: the support chats and
 * the emergency alerts alone. A private chat is read through `openPrivateChat`.
 */
const adminChatProcedure = adminProcedure
  .input(z.object({ chatId: z.uuid() }))
  .use(async ({ ctx, input, path, next }) => {
    await assertReachableChat(ctx, input.chatId, path, canManageChatOfType);
    return next({ ctx });
  });

/** For what changes a chat without showing its messages: the chat oversight reaches every chat. */
const chatSettingsProcedure = adminProcedure
  .input(z.object({ chatId: z.uuid() }))
  .use(async ({ ctx, input, path, next }) => {
    await assertReachableChat(
      ctx,
      input.chatId,
      path,
      (user, type) => canOverseeAllChats(user) || canManageChatOfType(user, type),
    );
    return next({ ctx });
  });

export const adminRouter = createTRPCRouter({
  // Generic Chat Management: every chat with its members, so for the chat oversight alone
  getChatList: trpcFullAdminProcedure
    .input(
      z
        .object({
          search: z.string().trim().max(100).optional(),
          type: z.enum(ChatType).optional(),
          page: z.number().min(1).optional().default(1),
          limit: z.number().min(1).max(100).optional().default(20),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const { prisma, user } = ctx;

      const filters: Prisma.ChatWhereInput[] = [];

      if (input?.type) {
        filters.push({ type: input.type });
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
          ],
        });
      }

      const whereClause: Prisma.ChatWhereInput = filters.length > 0 ? { AND: filters } : {};

      const page = input?.page ?? 1;
      const limit = input?.limit ?? 20;
      const skip = (page - 1) * limit;

      const [chats, total] = await Promise.all([
        prisma.chat.findMany({
          where: whereClause,
          include: {
            chatMemberships: {
              include: {
                user: { select: { name: true, uuid: true } },
              },
            },
          },
          orderBy: { lastUpdate: 'desc' },
          skip,
          take: limit,
        }),
        prisma.chat.count({ where: whereClause }),
      ]);
      // Grouped over this page rather than a `_count` of the relation: Prisma 7 joins a
      // relation count against a count over the whole `Message` table, see
      // https://github.com/prisma/orm/issues/23669.
      const messageCounts = await prisma.message.groupBy({
        by: ['chatId'],
        where: { chatId: { in: chats.map((chat) => chat.uuid) } },
        _count: { _all: true },
      });
      const messageCountByChat = new Map(messageCounts.map((row) => [row.chatId, row._count._all]));

      return {
        chats: chats.map((chat) => ({
          id: chat.uuid,
          name: chat.name,
          description: chat.description,
          status: chat.status,
          isArchived: isChatArchived(chat),
          type: chat.type,
          caseNumber: formatCaseNumber(chat.caseNumber),
          capabilities: chat.capabilities,
          lastUpdate: chat.lastUpdate,
          messageCount: messageCountByChat.get(chat.uuid) ?? 0,
          members: chat.chatMemberships.map((m) => ({
            name: m.user.name,
            uuid: m.userId,
          })),
          // a member reads the chat in the app
          canBeOpened:
            PRIVATE_CHAT_TYPES.includes(chat.type) &&
            !chat.chatMemberships.some((m) => m.userId === user.uuid),
        })),
        total,
        page,
        limit,
      };
    }),

  openPrivateChat,

  // Support Chats
  listSupportChats: adminProcedure
    .input(
      z
        .object({
          status: z.enum(ChatStatus).optional(),
          search: z.string().optional(),
          type: z.enum(ChatType).optional(),
          includeId: z.uuid().optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }): Promise<ChatWithMessagePreview[]> => {
      const { prisma, user } = ctx;

      const type = input?.type ?? ChatType.SUPPORT_GROUP;
      if (!canManageChatOfType(user, type)) {
        throw new TRPCError({ code: 'FORBIDDEN' });
      }

      const filters: Prisma.ChatWhereInput[] = [{ type }];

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
            // only within the type asked for: any other chat would come with its messages.
            OR: [{ AND: filters }, { uuid: input.includeId, type }],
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
          // Admin view: Handle empty chats gracefully if needed, or throw.
          // Assuming all support chats have at least a creation message?
          // If not, we might need to handle this. For now throwing consistent with list-chats.
          // BUT: listSupportChats might return chats without messages if they are just created via some other means?
          // Let's safe guard.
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
          ...(chat.type === ChatType.EMERGENCY && {
            alert: describeAlert(chat.createdAt, messages),
          }),
        };
      });
    }),

  toggleChatCapability: chatSettingsProcedure
    .input(
      z.object({
        chatId: z.uuid(),
        capability: z.string(),
        isEnabled: z.boolean(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { prisma } = ctx;
      const chat = await prisma.chat.findUnique({
        where: { uuid: input.chatId },
        select: { capabilities: true, type: true },
      });

      if (!chat) throw new TRPCError({ code: 'NOT_FOUND' });

      const newCapabilities = input.isEnabled
        ? [...new Set([...chat.capabilities, input.capability as ChatCapability])]
        : chat.capabilities.filter((c) => (c as string) !== input.capability);

      if (chat.type === ChatType.ANNOUNCEMENT) {
        const { getPayload } = await import('payload');
        const { default: config } = await import('@payload-config');
        const payload = await getPayload({ config });

        const announcementChannels = await payload.find({
          collection: 'announcement-channels',
          where: {
            chatUuid: {
              equals: input.chatId,
            },
          },
          depth: 0,
          limit: 1,
        });

        if (announcementChannels.docs.length > 0) {
          const document_ = announcementChannels.docs[0];

          if (document_) {
            const allowEmojiReactions = newCapabilities.includes(ChatCapability.EMOJI_REACTIONS);
            const allowThreads = newCapabilities.includes(ChatCapability.THREADS);
            const allowThreadReplies =
              allowThreads && newCapabilities.includes(ChatCapability.THREAD_REPLIES);

            await payload.update({
              collection: 'announcement-channels',
              id: document_.id,
              data: {
                allowEmojiReactions,
                allowThreads,
                allowThreadReplies,
              },
            });
          }

          const updatedChat = await prisma.chat.findUnique({
            where: { uuid: input.chatId },
          });
          if (!updatedChat) throw new TRPCError({ code: 'NOT_FOUND' });
          return updatedChat;
        }
      }

      const updatedChat = await prisma.chat.update({
        where: { uuid: input.chatId },
        data: { capabilities: newCapabilities },
      });
      // Open chats take the change right away: their details are otherwise kept for minutes,
      // also across a reload, and a call button switched on would not show until then.
      chatPubSub
        .publish({
          type: 'chat_updated',
          chatId: input.chatId,
          senderId: SYSTEM_SENDER_ID,
          chat: { status: updatedChat.status, capabilities: updatedChat.capabilities },
        })
        .catch((error: unknown) => {
          logger.error('Failed to publish the chat_updated event on a capability change', {
            error,
            'chat.id': input.chatId,
          });
        });
      return updatedChat;
    }),

  getChatMessages: adminChatProcedure
    .input(z.object({ chatId: z.uuid() }))
    .query(async ({ ctx, input }) => {
      const { prisma, user } = ctx;

      const chat = await prisma.chat.findUnique({
        where: { uuid: input.chatId },
        include: {
          chatMemberships: {
            select: { userId: true },
          },
        },
      });

      if (!chat) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Chat not found',
        });
      }

      const customerIds = new Set(chat.chatMemberships.map((m) => m.userId));

      const messages = await prisma.message.findMany({
        where: { chatId: input.chatId },
        include: {
          contentVersions: {
            orderBy: { revision: 'desc' },
            take: 1,
          },
          sender: { select: { name: true, uuid: true } },
          messageEvents: {
            where: { type: { in: USER_RELEVANT_MESSAGE_EVENTS } },
            orderBy: { uuid: 'desc' },
          },
        },
        orderBy: { seq: 'asc' },
      });

      const formattedMessages = messages.map((m) => {
        const senderId = m.senderId ?? SYSTEM_SENDER_ID;
        const isAdminMessage = senderId !== SYSTEM_SENDER_ID && !customerIds.has(senderId);

        return {
          id: m.uuid,
          createdAt: m.createdAt,
          // the admin sees that a message was deleted, never what it said
          messagePayload: m.deletedAt === null ? (m.contentVersions[0]?.payload ?? {}) : {},
          ...(m.deletedAt instanceof Date ? { deletedAt: m.deletedAt } : {}),
          senderId,
          senderName: m.sender?.name,
          type: m.type,
          status: getStatusFromMessageEvents(m.messageEvents),
          isAdminMessage,
        };
      });

      return {
        messages: formattedMessages,
        currentUserId: user.uuid,
      };
    }),

  markChatAsRead: adminChatProcedure
    .input(z.object({ chatId: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      const { prisma, user } = ctx;

      const now = new Date();

      await prisma.chat.update({
        where: { uuid: input.chatId },
        data: { adminReadAt: now },
      });

      const lastMessage = await prisma.message.findFirst({
        where: { chatId: input.chatId },
        orderBy: { seq: 'desc' },
        select: { uuid: true, seq: true },
      });

      if (lastMessage) {
        await prisma.chatMembership
          .updateMany({
            where: {
              userId: user.uuid,
              chatId: input.chatId,
            },
            data: {
              lastReadSeq: lastMessage.seq,
              lastReadMessageId: lastMessage.uuid,
            },
          })
          .catch((error: unknown) => {
            logger.warn('Failed to advance the admin last-read marker', {
              error,
              'chat.id': input.chatId,
              'user.id': user.uuid,
            });
          });
      }

      // Publish real-time event to update standard users' checkmarks instantly
      void chatPubSub.publish({
        type: 'chat_read_by_admin',
        chatId: input.chatId,
        senderId: user.uuid,
      });

      return { success: true };
    }),

  postAdminMessage: adminChatProcedure
    .input(
      z.object({
        chatId: z.uuid(),
        content: z.string().min(1),
        type: z.enum(MessageType).optional().default(MessageType.TEXT_MSG),
        uuid: z.uuid().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { prisma, user } = ctx;

      const chat = await prisma.chat.findUnique({
        where: { uuid: input.chatId },
        select: { chatMemberships: true, name: true, type: true },
      });

      if (!chat) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Chat not found' });
      }

      const message = await prisma.message.create({
        data: {
          ...(input.uuid ? { uuid: input.uuid } : {}),
          chatId: input.chatId,
          senderId: user.uuid,
          type: input.type,
          contentVersions: {
            create: {
              payload:
                input.type === MessageType.IMAGE_MSG ? { url: input.content } : input.content,
            },
          },
          messageEvents: {
            create: [
              { type: MessageEventType.CREATED, userId: user.uuid },
              { type: MessageEventType.STORED },
            ],
          },
        },
      });

      await prisma.chat.update({
        where: { uuid: input.chatId },
        data: { lastUpdate: new Date() },
      });

      const recipientUserIds = chat.chatMemberships
        .filter((membership) => membership.userId !== user.uuid)
        .map((membership) => membership.userId);

      const returnedToUserIds = new Set(
        await unhideMembershipsOnNewMessage({
          prisma,
          chatId: input.chatId,
          chatType: chat.type,
          senderId: user.uuid,
        }),
      );
      // Who keeps the chat hidden also muted it, and hears nothing; as in `createMessage`.
      const isHelpChat = isHelpChatType(chat.type);
      const pushRecipientUserIds = chat.chatMemberships
        .filter(
          (membership) =>
            membership.userId !== user.uuid &&
            (isHelpChat || !membership.hasDeleted || returnedToUserIds.has(membership.userId)),
        )
        .map((membership) => membership.userId);

      // the same push text as `createMessage`: an image's content is its storage key
      const isImage = input.type === MessageType.IMAGE_MSG;
      const pushText = isImage ? imageSentText(user.name)[ctx.locale] : input.content;

      sendNotification(pushText, pushRecipientUserIds, input.chatId, message.uuid, {
        kind:
          chat.type === ChatType.EMERGENCY
            ? PushNotificationKind.EMERGENCY
            : PushNotificationKind.CHAT,
        chatName: chat.name,
        ...(isHelpChat ? { ignoreMute: true } : {}),
        ...(isImage ? {} : { senderName: user.name }),
        // No notificationType, like the in-app send in `create-message`: a reply from the
        // CMS Alert Management view rings like any chat message. Only the alert that
        // opens an emergency chat sirens (#1654).
      }).catch((error: unknown) => {
        logger.error('Failed to send the admin push notification', {
          error,
          'chat.id': input.chatId,
          'message.id': message.uuid,
        });
      });

      if (recipientUserIds.length > 0) {
        await prisma.messageEvent.createMany({
          data: recipientUserIds.map((userId) => ({
            userId: userId,
            messageId: message.uuid,
            type: MessageEventType.DISTRIBUTED,
          })),
        });
      }

      // Publish real-time event via PostgreSQL NOTIFY (fire-and-forget)
      chatPubSub
        .publish({
          type: 'new_message',
          chatId: input.chatId,
          senderId: user.uuid,
          message: {
            id: message.uuid,
            createdAt: message.createdAt,
            messagePayload:
              input.type === MessageType.IMAGE_MSG
                ? { url: input.content }
                : { text: input.content },
            senderId: user.uuid,
            senderName: user.name,
            status: MessageEventType.STORED,
            type: input.type,
            parentId: undefined,
          },
        })
        .catch((error: unknown) => {
          logger.error('Failed to publish the real-time admin message event', {
            error,
            'chat.id': input.chatId,
            'message.id': message.uuid,
          });
        });

      return message;
    }),

  getAdminUploadUrl: adminChatProcedure
    .input(chatImageUploadInputSchema)
    .mutation(({ input }) => createChatImageUploadUrl(input)),

  closeChat: chatSettingsProcedure
    .input(z.object({ chatId: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      const { prisma, user } = ctx;
      const chat = await prisma.chat.findUnique({
        where: { uuid: input.chatId },
        select: { capabilities: true, type: true },
      });

      if (!chat) throw new TRPCError({ code: 'NOT_FOUND' });
      const closeMessages: Record<ChatType, { en: string; de: string; fr: string }> = {
        [ChatType.EMERGENCY]: {
          en: `${user.name} has marked the emergency alert as completed.`,
          de: `${user.name} hat die Notfallmeldung als abgeschlossen markiert.`,
          fr: `${user.name} a marqué l'alerte d'urgence comme terminée.`,
        },
        [ChatType.SUPPORT_GROUP]: {
          en: `${user.name} has marked this issue as resolved.`,
          de: `${user.name} hat dieses Problem als gelöst markiert.`,
          fr: `${user.name} a marqué ce problème comme résolu.`,
        },
        [ChatType.GROUP]: {
          en: 'An admin has closed this chat.',
          de: 'Ein Admin hat diesen Chat geschlossen.',
          fr: 'Un administrateur a fermé ce chat.',
        },
        [ChatType.ONE_TO_ONE]: {
          en: 'An admin has closed this chat.',
          de: 'Ein Admin hat diesen Chat geschlossen.',
          fr: 'Un administrateur a fermé ce chat.',
        },
        [ChatType.COURSE_GROUP]: {
          en: 'An admin has closed this chat.',
          de: 'Ein Admin hat diesen Chat geschlossen.',
          fr: 'Un administrateur a fermé ce chat.',
        },
        [ChatType.ANNOUNCEMENT]: {
          en: 'This announcement channel has been closed.',
          de: 'Dieser Ankündigungskanal wurde geschlossen.',
          fr: "Ce canal d'annonces a été fermé.",
        },
        [ChatType.FORUM]: {
          en: 'This forum topic has been closed.',
          de: 'Dieses Forum-Thema wurde geschlossen.',
          fr: 'Ce thème du forum a été fermé.',
        },
        [ChatType.FORUM_CONVERSATION]: {
          en: 'This conversation has been closed.',
          de: 'Dieses Gespräch wurde geschlossen.',
          fr: 'Cette conversation a été fermée.',
        },
      };

      // Add system message
      const systemMessage = await prisma.message.create({
        data: {
          chatId: input.chatId,
          type: MessageType.SYSTEM_MSG,
          contentVersions: {
            create: {
              payload: {
                ...closeMessages[chat.type],
                systemMessageType: 'CHAT_CLOSED',
              },
            },
          },
          messageEvents: {
            create: [
              { type: MessageEventType.CREATED, userId: user.uuid },
              { type: MessageEventType.STORED },
            ],
          },
        },
      });

      const updatedChat = await prisma.chat.update({
        where: { uuid: input.chatId },
        data: {
          status: ChatStatus.CLOSED,
          lastUpdate: new Date(),
        },
      });

      // Publish real-time system message event via PostgreSQL NOTIFY
      chatPubSub
        .publish({
          type: 'new_message',
          chatId: input.chatId,
          senderId: SYSTEM_SENDER_ID,
          message: {
            id: systemMessage.uuid,
            createdAt: systemMessage.createdAt,
            messagePayload: {
              ...closeMessages[chat.type],
              systemMessageType: 'CHAT_CLOSED',
            },
            senderId: SYSTEM_SENDER_ID,
            status: MessageEventType.STORED,
            type: MessageType.SYSTEM_MSG,
            parentId: undefined,
          },
        })
        .catch((error: unknown) => {
          logger.error('Failed to publish the system message event on close', {
            error,
            'chat.id': input.chatId,
            'message.id': systemMessage.uuid,
          });
        });

      // Publish chat_updated event
      chatPubSub
        .publish({
          type: 'chat_updated',
          chatId: input.chatId,
          senderId: SYSTEM_SENDER_ID,
          chat: {
            status: ChatStatus.CLOSED,
            capabilities: chat.capabilities,
          },
        })
        .catch((error: unknown) => {
          logger.error('Failed to publish the chat_updated event on close', {
            error,
            'chat.id': input.chatId,
          });
        });

      return updatedChat;
    }),

  reopenChat: chatSettingsProcedure
    .input(z.object({ chatId: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      const { prisma, user } = ctx;
      const chat = await prisma.chat.findUnique({
        where: { uuid: input.chatId },
        select: { capabilities: true, type: true },
      });

      if (!chat) throw new TRPCError({ code: 'NOT_FOUND' });

      const reopenMessages: Record<ChatType, { en: string; de: string; fr: string }> = {
        [ChatType.EMERGENCY]: {
          en: `${user.name} has reopened the emergency alert.`,
          de: `${user.name} hat die Notfallmeldung wieder geöffnet.`,
          fr: `${user.name} a rouvert l'alerte d'urgence.`,
        },
        [ChatType.SUPPORT_GROUP]: {
          en: `${user.name} has reopened this issue.`,
          de: `${user.name} hat dieses Problem wieder geöffnet.`,
          fr: `${user.name} a rouvert ce problème.`,
        },
        [ChatType.GROUP]: {
          en: 'An admin has reopened this chat.',
          de: 'Ein Admin hat diesen Chat wieder geöffnet.',
          fr: 'Un administrateur a rouvert ce chat.',
        },
        [ChatType.ONE_TO_ONE]: {
          en: 'An admin has reopened this chat.',
          de: 'Ein Admin hat diesen Chat wieder geöffnet.',
          fr: 'Un administrateur a rouvert ce chat.',
        },
        [ChatType.COURSE_GROUP]: {
          en: 'An admin has reopened this chat.',
          de: 'Ein Admin hat diesen Chat wieder geöffnet.',
          fr: 'Un administrateur a rouvert ce chat.',
        },
        [ChatType.ANNOUNCEMENT]: {
          en: 'This announcement channel has been reopened.',
          de: 'Dieser Ankündigungskanal wurde wieder geöffnet.',
          fr: "Ce canal d'annonces a été rouvert.",
        },
        [ChatType.FORUM]: {
          en: 'This forum topic has been reopened.',
          de: 'Dieses Forum-Thema wurde wieder geöffnet.',
          fr: 'Ce thème du forum a été rouvert.',
        },
        [ChatType.FORUM_CONVERSATION]: {
          en: 'This conversation has been reopened.',
          de: 'Dieses Gespräch wurde wieder geöffnet.',
          fr: 'Cette conversation a été rouverte.',
        },
      };

      // Add system message
      const systemMessage = await prisma.message.create({
        data: {
          chatId: input.chatId,
          type: MessageType.SYSTEM_MSG,
          contentVersions: {
            create: {
              payload: {
                ...reopenMessages[chat.type],
                systemMessageType: 'CHAT_REOPENED',
              },
            },
          },
          messageEvents: {
            create: [
              { type: MessageEventType.CREATED, userId: user.uuid },
              { type: MessageEventType.STORED },
            ],
          },
        },
      });

      const updatedChat = await prisma.chat.update({
        where: { uuid: input.chatId },
        data: {
          status: ChatStatus.OPEN,
          // an archived chat refuses every message, whatever its status
          archivedAt: null,
          lastUpdate: new Date(),
        },
      });
      await unhideAllMemberships({ prisma, chatId: input.chatId, actorId: SYSTEM_SENDER_ID });

      // Publish real-time system message event via PostgreSQL NOTIFY
      chatPubSub
        .publish({
          type: 'new_message',
          chatId: input.chatId,
          senderId: SYSTEM_SENDER_ID,
          message: {
            id: systemMessage.uuid,
            createdAt: systemMessage.createdAt,
            messagePayload: {
              ...reopenMessages[chat.type],
              systemMessageType: 'CHAT_REOPENED',
            },
            senderId: SYSTEM_SENDER_ID,
            status: MessageEventType.STORED,
            type: MessageType.SYSTEM_MSG,
            parentId: undefined,
          },
        })
        .catch((error: unknown) => {
          logger.error('Failed to publish the system message event on reopen', {
            error,
            'chat.id': input.chatId,
            'message.id': systemMessage.uuid,
          });
        });

      // Publish chat_updated event
      chatPubSub
        .publish({
          type: 'chat_updated',
          chatId: input.chatId,
          senderId: SYSTEM_SENDER_ID,
          chat: {
            status: ChatStatus.OPEN,
            capabilities: chat.capabilities,
            archivedAt: null,
          },
        })
        .catch((error: unknown) => {
          logger.error('Failed to publish the chat_updated event on reopen', {
            error,
            'chat.id': input.chatId,
          });
        });

      return updatedChat;
    }),

  searchUsers: adminProcedure
    .input(
      z.object({
        search: z.string().optional(),
        hofId: z.string().optional(),
        quartierId: z.string().optional(),
        role: z.string().optional(),
      }),
    )
    .query(async ({ input }) => {
      const { getPayload } = await import('payload');
      const { default: config } = await import('@payload-config');
      const payload = await getPayload({ config });

      const whereConditions: import('payload').Where[] = [];

      if (typeof input.search === 'string' && input.search !== '') {
        const search = input.search;
        whereConditions.push({
          or: [
            { fullName: { contains: search } },
            { nickname: { contains: search } },
            { email: { contains: search } },
          ],
        });
      }

      const hofDirectory = await getHofDirectory(payload);

      if (input.hofId !== undefined) {
        whereConditions.push({ hoefe: { contains: input.hofId } });
      }

      if (input.quartierId !== undefined) {
        // a user is in a Quartier through any of their Höfe
        const hofIds = [...hofDirectory]
          .filter(([, hof]) => hof.quartier?.id === input.quartierId)
          .map(([id]) => id);
        whereConditions.push({ hoefe: { in: hofIds } });
      }

      if (typeof input.role === 'string' && input.role !== '') {
        const targetGroupIds = isRole(input.role) ? getRoleGroupIds(input.role) : [];

        if (targetGroupIds.length > 0) {
          whereConditions.push({
            'groups.id': {
              in: targetGroupIds,
            },
          });
        }
      }

      const queryWhere: import('payload').Where =
        whereConditions.length > 0 ? { and: whereConditions } : {};

      const { docs: users } = await payload.find({
        collection: 'users',
        where: queryWhere,
        limit: 100,
        depth: 0,
      });

      return users.map((u) => {
        const { hoefe, quartiere } = describeHoefe(toHofIds(u.hoefe), hofDirectory);
        return {
          id: u.id,
          fullName: u.fullName,
          nickname: u.nickname ?? '',
          email: u.email,
          hoefe,
          quartiere,
          description: u.description ?? undefined,
        };
      });
    }),

  getHofList: adminProcedure.query(async () => {
    const { getPayload } = await import('payload');
    const { default: config } = await import('@payload-config');
    const payload = await getPayload({ config });
    const hofDirectory = await getHofDirectory(payload);
    return [...hofDirectory]
      .map(([id, hof]) => ({ id, name: hof.name, quartier: hof.quartier }))
      .toSorted((a, b) => a.name.localeCompare(b.name, 'de'));
  }),

  addMemberToChat: adminChatProcedure
    .input(
      z.object({
        chatId: z.uuid(),
        userId: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { prisma } = ctx;
      const { chatId, userId } = input;

      const { getPayload } = await import('payload');
      const { default: config } = await import('@payload-config');
      const payload = await getPayload({ config });

      const userDocument = await payload.findByID({
        collection: 'users',
        id: userId,
      });

      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
      if (userDocument === undefined || userDocument === null) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'User not found in CMS.',
        });
      }

      const formattedName = formatUserFullName(userDocument.fullName, userDocument.nickname);

      // Ensure the user exists in PostgreSQL to satisfy foreign key constraints
      await prisma.user.upsert({
        where: { uuid: userId },
        create: {
          uuid: userId,
          name: formattedName,
          lastSeen: new Date('1970-01-01T00:00:00Z'),
        },
        update: {
          name: formattedName,
        },
      });

      // Add user to chat
      await prisma.chatMembership.upsert({
        where: {
          userId_chatId: {
            userId,
            chatId,
          },
        },
        create: {
          userId,
          chatId,
          chatPermission: ChatMembershipPermission.MEMBER,
        },
        // already a member who hid the chat: it returns with the new_chat event below
        update: { hasDeleted: false },
      });

      // Create a SYSTEM_MSG so it gets stored in history and displayed in the UI
      const joinMessagePayload = getJoinGroupMessagePayload(formattedName);

      const systemMessage = await prisma.message.create({
        data: {
          chatId,
          type: MessageType.SYSTEM_MSG,
          contentVersions: {
            create: [
              {
                payload: joinMessagePayload,
              },
            ],
          },
          messageEvents: {
            create: [{ type: MessageEventType.CREATED }, { type: MessageEventType.STORED }],
          },
        },
      });

      // Update chat lastUpdate timestamp so the chat re-sorts to the top
      await prisma.chat.update({
        where: { uuid: chatId },
        data: { lastUpdate: new Date() },
      });

      // Publish the 'new_message' real-time event so frontend streams display the system message
      // and automatically trigger invalidate('chatDetails'), which also reloads the details
      // screen's paged member list.
      chatPubSub
        .publish({
          type: 'new_message',
          chatId,
          senderId: SYSTEM_SENDER_ID,
          message: {
            id: systemMessage.uuid,
            createdAt: systemMessage.createdAt,
            messagePayload: joinMessagePayload,
            senderId: SYSTEM_SENDER_ID,
            status: MessageEventType.STORED,
            type: MessageType.SYSTEM_MSG,
          },
        })
        .catch((error: unknown) => {
          logger.error('Failed to publish the member-added event', {
            error,
            'chat.id': chatId,
            'message.id': systemMessage.uuid,
          });
        });

      // Notify the added user on their personal channel: their SSE connection is
      // not subscribed to this chat yet, so this is the only way their open chat
      // overview learns about the new chat without a reload.
      chatPubSub
        .publish(userId, {
          type: 'new_chat',
          chatId,
          senderId: SYSTEM_SENDER_ID,
        })
        .catch((error: unknown) => {
          logger.error('Failed to publish the new_chat event to the added member', {
            error,
            'chat.id': chatId,
            'user.id': userId,
          });
        });

      return { success: true };
    }),
});
