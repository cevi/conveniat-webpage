import {
  alertHandlerProcedure,
  chatSettingsProcedure,
  getAlertAccess,
  handleAlertChatProcedure,
  readAlertChatProcedure,
} from '@/features/admin/api/alert-procedures';
import { getAlertReporter } from '@/features/admin/api/get-alert-reporter';
import { listAlertChats } from '@/features/admin/api/list-alert-chats';
import { openPrivateChat } from '@/features/admin/api/open-private-chat';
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
import { getJoinGroupMessagePayload } from '@/features/chat/api/utils/system-message-helpers';
import {
  describeHoefe,
  getHofDirectory,
} from '@/features/payload-cms/payload-cms/utils/hof-directory';
import { toHofIds } from '@/features/payload-cms/payload-cms/utils/hof-membership';
import { PRIVATE_CHAT_TYPES } from '@/lib/chat-admin-access';
import { chatErrorTexts } from '@/lib/chat-error-texts';
import { createChatImageUploadUrl } from '@/lib/chat-image-upload';
import { chatImageDetailsSchema, chatImageUploadInputSchema } from '@/lib/chat-images';
import { chatMessageContentSchema } from '@/lib/chat-message-limits';
import { chatPubSub } from '@/lib/db/chat-pubsub';
import {
  type ChatMessageContent,
  findReplayedChatMessage,
  storeChatMessage,
} from '@/lib/db/store-chat-message';
import { unhideAllMemberships, unhideMembershipForUser } from '@/lib/db/unhide-chat-memberships';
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
import { pushLocaleOf } from '@/lib/push/recipient-locale';
import { sendNotification } from '@/lib/push/send-notification';
import { createErrorThrower } from '@/trpc/error-formatter';
import { createTRPCRouter, trpcFullAdminProcedure } from '@/trpc/init';
import { databaseTransactionWrapper } from '@/trpc/middleware/database-transaction-wrapper';
import { rateLimit } from '@/trpc/middleware/rate-limit';
import type { StaticTranslationString } from '@/types/types';
import { formatUserFullName } from '@/utils/format-user-name';
import { profilePictureUrlOrUndefined } from '@/utils/profile-picture-url';
import { createLogger } from '@/utils/server-logger';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';

const logger = createLogger('admin:router');

/** A refusal the Einsatzzentrale reads, see `chatErrorTexts`. */
const chatError = createErrorThrower(chatErrorTexts);

/**
 * The push to somebody who was added to an alert. It stands on a lock screen, so it does not say
 * whose alert it is.
 */
const addedToAlertTitle: StaticTranslationString = { de: 'Alarm', en: 'Alert', fr: 'Alerte' };
const addedToAlertBody: StaticTranslationString = {
  de: 'Die Einsatzzentrale hat dich zu einem Alarm hinzugefügt.',
  en: 'The operations centre added you to an alert.',
  fr: 'La centrale d’intervention t’a ajouté·e à une alerte.',
};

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

  listAlertChats,
  // the name pages opened before the last release still call
  listSupportChats: listAlertChats,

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

  getAlertAccess,
  getAlertReporter,

  getChatMessages: readAlertChatProcedure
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
          ...(m.editedAt instanceof Date ? { editedAt: m.editedAt } : {}),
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

  markChatAsRead: handleAlertChatProcedure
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

  /** The Einsatzzentrale's answer to an alert, which it writes without being a member. */
  postAdminMessage: handleAlertChatProcedure
    .input(
      z.object({
        content: chatMessageContentSchema,
        // the alert's banner, its questions and its final response are for server code alone
        type: z
          .enum([MessageType.TEXT_MSG, MessageType.IMAGE_MSG])
          .optional()
          .default(MessageType.TEXT_MSG),
        image: chatImageDetailsSchema.optional(),
        uuid: z.uuid().optional(),
      }),
    )
    .use(
      rateLimit({
        name: 'admin.postAdminMessage',
        limit: 20,
        windowMs: 10 * 1000,
        refuse: () => chatError('TOO_MANY_REQUESTS', 'tooManyAnswers'),
      }),
    )
    .use(databaseTransactionWrapper)
    .mutation(async ({ ctx, input }) => {
      const { prisma, user } = ctx;

      // before the check below: an answer whose response got lost is stored, also when the alert
      // was closed since
      const replayed =
        input.uuid === undefined
          ? undefined
          : await findReplayedChatMessage(prisma, {
              messageId: input.uuid,
              chatId: input.chatId,
              senderId: user.uuid,
            });
      if (replayed !== undefined) {
        return { uuid: replayed.uuid, createdAt: replayed.createdAt, senderId: replayed.senderId };
      }

      const chat = await prisma.chat.findUniqueOrThrow({
        where: { uuid: input.chatId },
        select: {
          name: true,
          type: true,
          status: true,
          archivedAt: true,
          chatMemberships: { select: { userId: true } },
        },
      });
      if (chat.status === ChatStatus.CLOSED || isChatArchived(chat)) {
        throw chatError('FORBIDDEN', 'alertClosed');
      }

      const isImage = input.type === MessageType.IMAGE_MSG;
      const content: ChatMessageContent = isImage
        ? { type: MessageType.IMAGE_MSG, payload: { url: input.content, ...input.image } }
        : { type: MessageType.TEXT_MSG, payload: { text: input.content } };
      const message = await storeChatMessage({
        prisma,
        messageId: input.uuid,
        chatId: input.chatId,
        chatType: chat.type,
        senderId: user.uuid,
        content,
        afterCommit: ctx.afterTransactionCommit,
      });

      const recipientUserIds = chat.chatMemberships
        .map(({ userId }) => userId)
        .filter((userId) => userId !== user.uuid);
      // the same push text as `createMessage`: an image's content is its storage key
      const pushText = isImage ? imageSentText(user.name)[ctx.locale] : input.content;
      const senderPictureUrl = profilePictureUrlOrUndefined(
        user.uuid,
        message.sender?.profilePictureVersion,
      );

      // Neither is awaited, so a slow push provider does not hold up the Einsatzzentrale.
      ctx.afterTransactionCommit(() => {
        sendNotification(pushText, recipientUserIds, input.chatId, message.uuid, {
          kind: PushNotificationKind.EMERGENCY,
          offSwitch: 'none',
          chatName: chat.name,
          ignoreMute: true,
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

        chatPubSub
          .publish({
            type: 'new_message',
            chatId: input.chatId,
            senderId: user.uuid,
            message: {
              id: message.uuid,
              createdAt: message.createdAt,
              messagePayload: content.payload,
              senderId: user.uuid,
              senderName: user.name,
              ...(senderPictureUrl === undefined ? {} : { senderPictureUrl }),
              status: MessageEventType.STORED,
              type: content.type,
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
      });

      return { uuid: message.uuid, createdAt: message.createdAt, senderId: message.senderId };
    }),

  getAdminUploadUrl: handleAlertChatProcedure
    .input(chatImageUploadInputSchema)
    .mutation(({ input }) => createChatImageUploadUrl(input)),

  closeChat: chatSettingsProcedure
    .input(z.object({ chatId: z.uuid() }))
    .use(databaseTransactionWrapper)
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

      // the condition is checked by the write, so of two people who close it at once only one leaves
      // a message in the chat
      const { count } = await prisma.chat.updateMany({
        where: { uuid: input.chatId, status: { not: ChatStatus.CLOSED } },
        data: { status: ChatStatus.CLOSED, lastUpdate: new Date() },
      });
      if (count === 0) return { success: true };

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

      ctx.afterTransactionCommit(() => {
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
      });

      return { success: true };
    }),

  reopenChat: chatSettingsProcedure
    .input(z.object({ chatId: z.uuid() }))
    .use(databaseTransactionWrapper)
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

      // the condition is checked by the write, so of two people who reopen it at once only one
      // leaves a message in the chat
      const { count } = await prisma.chat.updateMany({
        where: {
          uuid: input.chatId,
          OR: [{ status: { not: ChatStatus.OPEN } }, { archivedAt: { not: null } }],
        },
        data: {
          status: ChatStatus.OPEN,
          // an archived chat refuses every message, whatever its status
          archivedAt: null,
          lastUpdate: new Date(),
        },
      });
      if (count === 0) return { success: true };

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

      await unhideAllMemberships({
        prisma,
        chatId: input.chatId,
        actorId: SYSTEM_SENDER_ID,
        afterCommit: ctx.afterTransactionCommit,
      });

      ctx.afterTransactionCommit(() => {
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
      });

      return { success: true };
    }),

  /** People to add to an alert. The email address and the notes on a person stay out of it. */
  searchUsers: alertHandlerProcedure
    .input(
      z.object({
        search: z.string().optional(),
        hofId: z.string().optional(),
        quartierId: z.string().optional(),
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
          or: [{ fullName: { contains: search } }, { nickname: { contains: search } }],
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
          hoefe,
          quartiere,
        };
      });
    }),

  getHofList: alertHandlerProcedure.query(async () => {
    const { getPayload } = await import('payload');
    const { default: config } = await import('@payload-config');
    const payload = await getPayload({ config });
    const hofDirectory = await getHofDirectory(payload);
    return [...hofDirectory]
      .map(([id, hof]) => ({ id, name: hof.name, quartier: hof.quartier }))
      .toSorted((a, b) => a.name.localeCompare(b.name, 'de'));
  }),

  addMemberToChat: handleAlertChatProcedure
    .input(
      z.object({
        chatId: z.uuid(),
        userId: z.string(),
      }),
    )
    // before the transaction, which a slow CMS must not hold open
    .use(async ({ input, next }) => {
      const { getPayload } = await import('payload');
      const { default: config } = await import('@payload-config');
      const payload = await getPayload({ config });

      const userDocument = await payload.findByID({
        collection: 'users',
        id: input.userId,
      });

      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
      if (userDocument === undefined || userDocument === null) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'User not found in CMS.',
        });
      }

      const formattedName = formatUserFullName(userDocument.fullName, userDocument.nickname);
      return next({ ctx: { formattedName } });
    })
    .use(databaseTransactionWrapper)
    .mutation(async ({ ctx, input }) => {
      const { prisma, formattedName, user } = ctx;
      const { chatId, userId } = input;

      const chat = await prisma.chat.findUniqueOrThrow({
        where: { uuid: chatId },
        select: { status: true, archivedAt: true },
      });
      if (chat.status === ChatStatus.CLOSED || isChatArchived(chat)) {
        throw chatError('FORBIDDEN', 'alertClosedForNewMembers');
      }

      // Ensure the user exists in PostgreSQL to satisfy foreign key constraints
      const { locale: storedLocale } = await prisma.user.upsert({
        where: { uuid: userId },
        create: {
          uuid: userId,
          name: formattedName,
          lastSeen: new Date('1970-01-01T00:00:00Z'),
        },
        update: {
          name: formattedName,
        },
        select: { locale: true },
      });

      const { count } = await prisma.chatMembership.createMany({
        data: { userId, chatId, chatPermission: ChatMembershipPermission.MEMBER },
        skipDuplicates: true,
      });
      if (count === 0) {
        // a member already, who did not join just now but may have hidden the chat
        await unhideMembershipForUser({
          prisma,
          chatId,
          userId,
          actorId: SYSTEM_SENDER_ID,
          afterCommit: ctx.afterTransactionCommit,
        });
        return { success: true };
      }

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

      ctx.afterTransactionCommit(() => {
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

        if (userId === user.uuid) return;
        // on the regular channel: the siren is for the alert itself
        const locale = pushLocaleOf(storedLocale);
        sendNotification(addedToAlertBody[locale], [userId], chatId, undefined, {
          kind: PushNotificationKind.EMERGENCY,
          offSwitch: 'none',
          title: addedToAlertTitle[locale],
        }).catch((error: unknown) => {
          logger.error('Failed to push to somebody who was added to an alert', {
            error,
            'chat.id': chatId,
            'user.id': userId,
          });
        });
      });

      return { success: true };
    }),
});
