import type { AlertedTeam } from '@/features/emergency/api/alert-recipients';
import { findAlertRecipients } from '@/features/emergency/api/alert-recipients';
import type { EmergencyCardDto } from '@/features/emergency/api/emergency-card-dto';
import { toEmergencyCardDto } from '@/features/emergency/api/emergency-card-dto';
import { getAlertSettingsCached } from '@/features/payload-cms/api/cached-globals';
import { Roles } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { LOCALE } from '@/features/payload-cms/payload-cms/locales';
import type { AlertSetting, EmergencyCard } from '@/features/payload-cms/payload-types';
import { SYSTEM_MSG_TYPE_EMERGENCY_ALERT } from '@/lib/chat-shared';
import { chatPubSub } from '@/lib/db/chat-pubsub';
import type { Prisma } from '@/lib/prisma/client';
import {
  ChatCapability,
  ChatMembershipPermission,
  ChatType,
  MessageEventType,
  MessageType,
  PushNotificationKind,
} from '@/lib/prisma/enums';
import { groupRecipientsByPushLocale } from '@/lib/push/recipient-locale';
import { sendNotification } from '@/lib/push/send-notification';
import { invariantError } from '@/trpc/error-formatter';
import { createTRPCRouter, publicProcedure, trpcBaseProcedure } from '@/trpc/init';
import { databaseTransactionWrapper } from '@/trpc/middleware/database-transaction-wrapper';
import { rateLimit } from '@/trpc/middleware/rate-limit';
import type { Locale, StaticTranslationString } from '@/types/types';
import { createLogger } from '@/utils/server-logger';
import config from '@payload-config';
import { TRPCError } from '@trpc/server';
import { getPayload } from 'payload';
import { z } from 'zod';

const logger = createLogger('emergency:router');

const GeolocationCoordinatesSchema = z.object({
  latitude: z.number(),
  longitude: z.number(),
});

const EpochTimeStampSchema = z.number();

const GeolocationPositionSchema = z.object({
  coords: GeolocationCoordinatesSchema,
  timestamp: EpochTimeStampSchema,
});

const newAlertSchema = z.object({
  location: GeolocationPositionSchema.optional(),
  /**
   * Picked by the phone, one per alarm, and the id of the chat. It makes the alarm safe to send
   * again when the answer got lost: the second call finds the chat instead of opening another case.
   */
  alertId: z.uuid().optional(),
});

const alertLocationSchema = z.object({
  chatId: z.uuid(),
  location: GeolocationPositionSchema,
});

/** What a location message holds. */
const locationPayload = ({
  coords,
}: z.infer<typeof GeolocationPositionSchema>): Prisma.InputJsonObject => ({
  location: { latitude: coords.latitude, longitude: coords.longitude },
});

/**
 * Formats an instant as the calendar day a clock at the camp shows, `YYYY-MM-DD`.
 *
 * The containers run in UTC, so the server's own day would still be yesterday for the first two
 * hours of a Swiss summer day.
 */
const campDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Zurich',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const emergencyFromText: StaticTranslationString = {
  de: 'Notfall von',
  en: 'Emergency from',
  fr: 'Urgence de',
};

/** The name of the emergency chat, and the title of the push that alerts the piket. */
const resolveEmergencyChatName = (locale: Locale, name: string): string =>
  `${emergencyFromText[locale]} ${name}`;

/**
 * The app calls the Einsatzzentrale within three seconds of the alarm. A push that arrives while
 * the dialler opens is lost: Android still hands it to the page, which is paused already.
 */
const ALARM_RECEIVED_DELAY_SECONDS = 5;

/** The push that tells the reporter the alarm got through, which the dialler hides from them. */
const alarmReceivedTitle: StaticTranslationString = {
  de: 'Alarm ausgelöst',
  en: 'Alarm triggered',
  fr: 'Alerte déclenchée',
};

/** Short, so that it fits on the one line of a banner. */
const alarmReceivedBody = (locale: Locale, caseNumber: string): string => {
  const text: StaticTranslationString = {
    de: `Fall ${caseNumber}. Tippe für den Chat.`,
    en: `Case ${caseNumber}. Tap for the chat.`,
    fr: `Cas ${caseNumber}. Touche pour le chat.`,
  };
  return text[locale];
};

const STAND_IN_ALERTED: Record<Exclude<AlertedTeam, 'piket'>, StaticTranslationString> = {
  [Roles.EmergencyCenter]: {
    de: 'Die Einsatzzentrale wurde alarmiert',
    en: 'The operations centre was alerted',
    fr: 'La centrale d’intervention a été alertée',
  },
  [Roles.FullAdmin]: {
    de: 'Das Admin-Team wurde alarmiert',
    en: 'The admin team was alerted',
    fr: 'L’équipe d’administration a été alertée',
  },
};

/**
 * Says in the chat who was alerted: whoever is on piket by name, a team that stands in for them
 * in one line. The reporter reads it, so it does not say that nobody was on duty.
 */
const describeAlertedMembers = (locale: Locale, team: AlertedTeam, names: string[]): string[] => {
  if (names.length === 0) return [];
  if (team !== 'piket') {
    const person: StaticTranslationString =
      names.length === 1
        ? { de: 'Person', en: 'person', fr: 'personne' }
        : { de: 'Personen', en: 'people', fr: 'personnes' };
    return [`${STAND_IN_ALERTED[team][locale]} (${names.length} ${person[locale]})`];
  }
  const added: StaticTranslationString = {
    de: 'wurde automatisch hinzugefügt (Piket-Dienst)',
    en: 'was automatically added (Piket service)',
    fr: 'a été ajouté automatiquement (Service de piquet)',
  };
  return names.map((name) => `${name} ${added[locale]}`);
};

const alertAnswer = (
  chatId: string,
): { success: boolean; redirectUrl: string; chatId: string } => ({
  success: true,
  redirectUrl: `/app/chat/${chatId}`,
  chatId,
});

export const emergencyRouter = createTRPCRouter({
  getAlertSettings: publicProcedure.query(async ({ ctx }) => {
    return await getAlertSettingsCached(ctx.locale, false, 'de'); // fallback to german
  }),

  getEmergencyCards: publicProcedure.query(async ({ ctx }): Promise<EmergencyCardDto[]> => {
    const payloadAPI = await getPayload({ config });
    const findPublishedIn = async (locale: Locale): Promise<EmergencyCard[]> => {
      const { docs } = await payloadAPI.find({
        collection: 'emergency-cards',
        limit: 100,
        depth: 1, // populates the documents and images, which is all the card renders
        locale,
        // for the PDFs and the names of the numbers, which a language may lack; a card published in
        // a language has its texts in it
        fallbackLocale: LOCALE.DE,
        draft: false,
        // Documents carry their own permissions. Without this the local API populates every
        // linked document, and a restricted one would show up on the card for everybody.
        overrideAccess: false,
        where: {
          _localized_status: {
            equals: { published: true },
          },
        },
      });
      return docs;
    };
    // a card that is not published in the reader's language is shown in German
    const [german, translated] = await Promise.all([
      findPublishedIn(LOCALE.DE),
      ctx.locale === LOCALE.DE ? [] : findPublishedIn(ctx.locale),
    ]);
    const translatedIds = new Set(translated.map((card) => card.id));
    // Sorted here and not in the query: Payload fills in the default order of a card that has none
    // stored, while MongoDB would put that card before all others. Ties are newest first.
    return [...translated, ...german.filter((card) => !translatedIds.has(card.id))]
      .toSorted(
        (first, second) =>
          first.order - second.order || second.createdAt.localeCompare(first.createdAt),
      )
      .map((card) => toEmergencyCardDto(card));
  }),

  newAlert: trpcBaseProcedure
    .input(newAlertSchema)
    .use(databaseTransactionWrapper) // Ensure database transaction is used
    .mutation(async ({ input, ctx }) => {
      const { user, prisma } = ctx;
      const { location, alertId } = input;

      // Ensure user exists in DB to prevent relation errors
      // Use upsert to create if missing or update if existing (syncing name)
      await prisma.user.upsert({
        where: { uuid: user.uuid },
        create: {
          uuid: user.uuid,
          name: user.name,
          lastSeen: new Date(),
        },
        update: {
          name: user.name,
          lastSeen: new Date(),
        },
      });

      // The reporter's nickname and their coordinates are personal data, so neither
      // belongs in a log line that is shipped to Loki and kept.
      logger.debug('New emergency alert received', {
        'user.id': user.uuid,
        'alert.location.present': location !== undefined,
      });

      // Prepare messages with explicit timestamps to ensure order: System -> Location -> Question
      const baseTime = new Date();

      // Human-readable case number, YYYY-MM-DD-XXX, numbered per camp day.
      const dateString = campDateFormatter.format(baseTime);

      // Two alerts on the same day (or one double tap) would otherwise both count the same
      // number of cases and try to insert the same case number. The unique violation of the
      // second one aborts its whole transaction, so a retry could never succeed. Holding a lock
      // per day until this transaction ends lets the second alert count the first one instead.
      await prisma.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`emergency-case:${dateString}`}, 0))`;

      // The day's lock is held, so an earlier send of the same alarm has either committed or failed.
      if (alertId !== undefined) {
        const raisedBefore = await prisma.chat.findFirst({
          where: {
            uuid: alertId,
            type: ChatType.EMERGENCY,
            chatMemberships: { some: { userId: user.uuid } },
          },
          select: { uuid: true },
        });
        if (raisedBefore) return alertAnswer(raisedBefore.uuid);
      }

      // Counted by case number rather than by creation time, so the count covers exactly the
      // numbers the unique constraint compares against.
      const countToday = await prisma.chat.count({
        where: {
          type: ChatType.EMERGENCY,
          caseNumber: { startsWith: `${dateString}-` },
        },
      });

      const caseNumber = `${dateString}-${String(countToday + 1).padStart(3, '0')}`;

      const payloadAPI = await getPayload({ config });
      const alertSettings: AlertSetting = await payloadAPI.findGlobal({
        slug: 'alert_settings',
        locale: ctx.locale,
        fallbackLocale: 'de',
      });

      const { team: alertedTeam, members: alertedMembers } = await findAlertRecipients(
        payloadAPI,
        user.uuid,
        baseTime,
      );

      // Ensure everyone who is alerted exists in Postgres User table
      for (const member of alertedMembers) {
        await prisma.user.upsert({
          where: { uuid: member.id },
          create: {
            uuid: member.id,
            name: member.name,
            lastSeen: new Date('1970-01-01T00:00:00Z'),
          },
          update: {
            name: member.name,
          },
        });
      }

      // Base additional messages (Location, Questions, Piket notifications)
      const additionalMessagesToCreate: Prisma.MessageCreateWithoutChatInput[] = [];

      // 2. Location Message (if available)
      if (location) {
        additionalMessagesToCreate.push({
          contentVersions: {
            create: {
              payload: locationPayload(location),
            },
          },
          type: MessageType.LOCATION_MSG,
          createdAt: new Date(baseTime.getTime() + 100), // +100ms
          messageEvents: {
            create: [{ type: MessageEventType.STORED }],
          },
        });
      }

      // 3. First question, or right away the number to call when there is nothing to ask
      const firstQuestion =
        alertSettings.askQuestionsAfterAlert === true ? alertSettings.questions?.[0] : undefined;
      if (firstQuestion) {
        additionalMessagesToCreate.push({
          contentVersions: {
            create: {
              payload: {
                question: firstQuestion.question,
                options: firstQuestion.options.map((o) => ({
                  id: o.id,
                  option: o.option,
                })),
                selectedOption: undefined,
                questionRefId: firstQuestion.id,
              },
            },
          },
          type: MessageType.ALERT_QUESTION,
          sender: { connect: { uuid: user.uuid } },
          createdAt: new Date(baseTime.getTime() + 200), // +200ms
          messageEvents: {
            create: [{ type: MessageEventType.STORED }],
          },
        });
      } else {
        additionalMessagesToCreate.push({
          contentVersions: {
            create: {
              payload: {
                message: alertSettings.finalResponseMessage,
                phoneNumber: alertSettings.emergencyPhoneNumber,
              },
            },
          },
          type: MessageType.ALERT_RESPONSE,
          createdAt: new Date(baseTime.getTime() + 200), // +200ms
          messageEvents: {
            create: [{ type: MessageEventType.STORED }],
          },
        });
      }

      // 4. System messages that say who was alerted
      for (const [index, messageText] of describeAlertedMembers(
        ctx.locale,
        alertedTeam,
        alertedMembers.map((member) => member.name),
      ).entries()) {
        additionalMessagesToCreate.push({
          contentVersions: {
            create: {
              payload: messageText,
            },
          },
          type: MessageType.SYSTEM_MSG,
          createdAt: new Date(baseTime.getTime() + 210 + index * 10), // +210ms, +220ms, etc.
          messageEvents: {
            create: [{ type: MessageEventType.STORED }],
          },
        });
      }

      const emergencyAlertSystemMessage = {
        payload: {
          system_msg_type: SYSTEM_MSG_TYPE_EMERGENCY_ALERT,
          userUuid: user.uuid,
          userName: user.name,
          userNickname: user.nickname,
          caseNumber,
        },
      };

      const messagesToCreate: Prisma.MessageCreateWithoutChatInput[] = [
        {
          contentVersions: { create: emergencyAlertSystemMessage },
          type: MessageType.SYSTEM_MSG,
          createdAt: baseTime,
          messageEvents: {
            create: [{ type: MessageEventType.STORED }],
          },
        },
        ...additionalMessagesToCreate,
      ];

      const chat = await prisma.chat.create({
        data: {
          ...(alertId !== undefined && { uuid: alertId }),
          name: resolveEmergencyChatName(ctx.locale, user.name),
          type: ChatType.EMERGENCY,
          caseNumber,

          messages: {
            create: messagesToCreate,
          },

          chatMemberships: {
            create: [
              {
                user: { connect: { uuid: user.uuid } },
                chatPermission: ChatMembershipPermission.MEMBER,
              },
              ...alertedMembers.map((member) => ({
                user: { connect: { uuid: member.id } },
                chatPermission: ChatMembershipPermission.MEMBER,
              })),
            ],
          },
          capabilities: [ChatCapability.CAN_SEND_MESSAGES],
        },
      });

      // Everything after the insert tells someone about the chat, so it waits for the commit:
      // before it, a rollback would leave people woken up for a chat that never existed, and
      // someone tapping the push fast enough would open a chat that is not visible yet.
      const chatUuid = chat.uuid;

      // Logged once the alert exists, so a rolled back one leaves no trace of a missing piket.
      ctx.afterTransactionCommit(() => {
        if (alertedMembers.length === 0) {
          logger.error('An emergency alert reached nobody', { 'chat.id': chatUuid });
        } else if (alertedTeam !== 'piket') {
          logger.warn('Nobody is on emergency piket, the alert went to the team standing in', {
            'chat.id': chatUuid,
            'alert.team': alertedTeam,
            'alert.recipient.count': alertedMembers.length,
          });
        }
      });

      // Wake up everyone who is alerted, each in their own language rather than the reporter's
      if (alertedMembers.length > 0) {
        const recipientsByLocale = await groupRecipientsByPushLocale(
          prisma,
          alertedMembers.map((m) => m.id),
        );

        ctx.afterTransactionCommit(() => {
          for (const [locale, recipientIds] of recipientsByLocale) {
            const title = resolveEmergencyChatName(locale, user.name);
            sendNotification(`${title}! (${caseNumber})`, recipientIds, chatUuid, undefined, {
              kind: PushNotificationKind.EMERGENCY,
              offSwitch: 'none',
              chatName: title,
              // The alert that starts the emergency chat is the one push that has to wake a
              // person up, so it goes out on the siren channel rather than the regular
              // chat channel.
              notificationType: 'emergency',
            }).catch((error: unknown) => {
              logger.error('Failed to send the emergency push notification', {
                error,
                'chat.id': chatUuid,
                'notification.locale': locale,
                'notification.recipient.count': recipientIds.length,
              });
            });
          }
        });
      }

      // On the regular channel: the siren is for those who have to come, and whoever raises an
      // alarm may be hiding from somebody.
      ctx.afterTransactionCommit(() => {
        sendNotification(
          alarmReceivedBody(ctx.locale, caseNumber),
          [user.uuid],
          chatUuid,
          undefined,
          {
            kind: PushNotificationKind.EMERGENCY,
            offSwitch: 'none',
            title: alarmReceivedTitle[ctx.locale],
            delaySeconds: ALARM_RECEIVED_DELAY_SECONDS,
          },
        ).catch((error: unknown) => {
          logger.error('Failed to confirm the emergency alert to its reporter', {
            error,
            'chat.id': chatUuid,
          });
        });
      });

      // Announce the new chat on the personal channels of everyone who was just
      // added (alerting user + everyone alerted): their SSE connections
      // are not subscribed to the freshly created chat, so without this their
      // open chat overviews would only learn about the chat after a reload.
      // Deferred until after the transaction commits so the refetch it triggers
      // cannot read the pre-membership state.
      const memberIdsToAnnounce = [user.uuid, ...alertedMembers.map((member) => member.id)];
      ctx.afterTransactionCommit(() => {
        for (const memberId of memberIdsToAnnounce) {
          chatPubSub
            .publish(memberId, {
              type: 'new_chat',
              chatId: chatUuid,
              senderId: user.uuid,
            })
            .catch((error: unknown) => {
              logger.error('Failed to publish the new_chat event for an emergency chat', {
                error,
                'chat.id': chatUuid,
                'user.id': memberId,
              });
            });
        }
      });

      // Fetch the created messages from DB to get their real UUIDs and content payloads
      const createdMessages = await prisma.message.findMany({
        where: { chatId: chat.uuid },
        include: {
          contentVersions: {
            take: 1,
            orderBy: { revision: 'desc' },
          },
        },
        orderBy: { seq: 'asc' },
      });

      // Publish new_message events for each message to notify administrators in real-time
      ctx.afterTransactionCommit(() => {
        for (const message of createdMessages) {
          chatPubSub
            .publish({
              type: 'new_message',
              chatId: chatUuid,
              senderId: message.senderId ?? user.uuid,
              message: {
                id: message.uuid,
                createdAt: message.createdAt,
                messagePayload: message.contentVersions[0]?.payload ?? {},
                senderId: message.senderId ?? undefined,
                status: MessageEventType.STORED,
                type: message.type,
              },
            })
            .catch((error: unknown) => {
              logger.error('Failed to publish the real-time event for an emergency message', {
                error,
                'chat.id': chatUuid,
                'message.id': message.uuid,
              });
            });
        }
      });

      return alertAnswer(chat.uuid);
    }),

  /**
   * Adds where the reporter is to an alarm that went out without it, because the phone was still
   * asking whether the app may know the location or still looking for it.
   */
  addAlertLocation: trpcBaseProcedure
    .input(alertLocationSchema)
    .use(
      rateLimit({
        name: 'emergency.addAlertLocation',
        limit: 10,
        windowMs: 60 * 1000,
        // sent in the background, so nobody reads the refusal
        refuse: () =>
          new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'Too many alert locations.' }),
      }),
    )
    .use(databaseTransactionWrapper)
    .mutation(async ({ input, ctx }): Promise<void> => {
      const { user, prisma } = ctx;
      const { chatId, location } = input;

      // one location per alarm, also when the phone sends it twice
      await prisma.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`emergency-location:${chatId}`}, 0))`;

      // the first message of the chat names who raised the alarm; the others in it may not say
      // where that person is
      const ownAlert = await prisma.message.findFirst({
        where: {
          chatId,
          type: MessageType.SYSTEM_MSG,
          chat: { type: ChatType.EMERGENCY },
          contentVersions: {
            some: {
              AND: [
                { payload: { path: ['system_msg_type'], equals: SYSTEM_MSG_TYPE_EMERGENCY_ALERT } },
                { payload: { path: ['userUuid'], equals: user.uuid } },
              ],
            },
          },
        },
        select: { uuid: true },
      });
      if (!ownAlert) throw invariantError('NOT_FOUND', 'Not an alarm this user raised.');

      const known = await prisma.message.findFirst({
        where: { chatId, type: MessageType.LOCATION_MSG },
        select: { uuid: true },
      });
      if (known) return;

      const payload = locationPayload(location);
      const message = await prisma.message.create({
        data: {
          chatId,
          type: MessageType.LOCATION_MSG,
          contentVersions: { create: { payload } },
          messageEvents: { create: [{ type: MessageEventType.STORED }] },
        },
      });

      ctx.afterTransactionCommit(() => {
        chatPubSub
          .publish({
            type: 'new_message',
            chatId,
            senderId: user.uuid,
            message: {
              id: message.uuid,
              createdAt: message.createdAt,
              messagePayload: payload,
              senderId: undefined,
              status: MessageEventType.STORED,
              type: message.type,
            },
          })
          .catch((error: unknown) => {
            logger.error('Failed to publish the real-time event for an emergency message', {
              error,
              'chat.id': chatId,
              'message.id': message.uuid,
            });
          });
      });
    }),
});
