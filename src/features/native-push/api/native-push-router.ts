import { PUSH_DEVICE_STALE_MS } from '@/lib/push/push-device-staleness';
import { PushSubscriptionSchema } from '@/schemas/push';
import { createTRPCRouter, trpcAdminProcedure, trpcBaseProcedure } from '@/trpc/init';
import { getPayloadUserFromNextAuthUser } from '@/utils/auth-helpers';
import { createLogger } from '@/utils/server-logger';
import config from '@payload-config';
import { TRPCError } from '@trpc/server';
import { getPayload } from 'payload';
import { z } from 'zod';

const logger = createLogger('native-push:router');

export const nativePushRouter = createTRPCRouter({
  registerDevice: trpcBaseProcedure
    .input(
      z.object({
        token: z.string().min(1),
        platform: z.enum(['ios', 'android']),
        deviceId: z.string().optional(),
        /** Sent by app builds that draw chat notifications themselves, see `push-transport`. */
        rendersChatNotifications: z.boolean().optional(),
        /**
         * Whether the system shows this app's notifications, from the app's settings in Android
         * or iOS. Older app builds leave it out; they register only while it is on.
         */
        notificationsEnabled: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const notificationsEnabled = input.notificationsEnabled !== false;
      logger.debug('Registering a device', {
        'device.platform': input.platform,
        'device.renders_chat_notifications': input.rendersChatNotifications === true,
        'device.notifications_enabled': notificationsEnabled,
      });

      const payload = await getPayload({ config });
      const payloadUser = await getPayloadUserFromNextAuthUser(payload, ctx.user);

      if (!payloadUser) {
        logger.warn('Device registration rejected, the user was not found');
        throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found' });
      }

      logger.debug('Deduplicating the existing token and device', { 'user.id': payloadUser.id });

      /**
       * Stores the subscription for this device and reports whether it was newly
       * created, or `undefined` when there was nothing to store: a phone with
       * notifications off only updates a subscription it already has.
       *
       * An upsert keyed on the unique `token`, not a delete-then-write. The old
       * sequence removed rows to make room for the write, which is what let parallel
       * registrations destroy each other: one call deleted the row another was about
       * to update. Claiming the existing row instead keeps its id stable, so the
       * worst a concurrent registration can do now is write the same values twice.
       *
       * Every lookup lives inside, so a retry sees whatever the competing write left
       * behind rather than a stale read.
       */
      const persistSubscription = async (): Promise<boolean | undefined> => {
        // Normalised once, then both stored and looked up in that form. Storing the
        // raw value while matching on the trimmed one would make a padded id - a
        // legacy or hand-edited `localStorage` entry - fail to find its own row on
        // every token rotation, and each rotation would add another subscription.
        const deviceId = input.deviceId?.trim();

        const data = {
          platform: input.platform,
          token: input.token,
          user: payloadUser.id,
          deviceId: deviceId ?? null,
          // Every registration states it anew, so a device that went back to an older build
          // gets notifications the system draws again.
          rendersChatNotifications: input.rendersChatNotifications === true,
          // Turned off in the phone's settings, the token stays valid and Firebase keeps
          // accepting sends that the phone then drops. The row stays, so the sends skip it and
          // the desktop hint can say so, and the next start with notifications on resumes it.
          notificationsEnabled,
          lastUsedAt: new Date().toISOString(),
        };

        // `token` is unique, so at most one row can hold it. Whoever owned that row
        // before - this user on an earlier launch, or another account that used this
        // device - it is claimed rather than deleted and recreated. The unique index
        // already guarantees what the old delete was enforcing by hand.
        const rowsForToken = await payload.find({
          collection: 'push-notification-subscriptions',
          where: { token: { equals: input.token } },
          limit: 1,
        });
        const tokenRowId = rowsForToken.docs[0]?.id;
        if (tokenRowId !== undefined) {
          await payload.update({
            collection: 'push-notification-subscriptions',
            id: tokenRowId,
            data,
          });
          return false;
        }

        // Same device, rotated token: FCM issued a new one and this user's existing
        // row still points at the old. Update it in place, otherwise it lingers as a
        // subscription that can never be delivered to again.
        if (deviceId !== undefined && deviceId !== '') {
          const rowsForDevice = await payload.find({
            collection: 'push-notification-subscriptions',
            where: {
              and: [{ user: { equals: payloadUser.id } }, { deviceId: { equals: deviceId } }],
            },
            limit: 1,
          });
          const deviceRowId = rowsForDevice.docs[0]?.id;
          if (deviceRowId !== undefined) {
            await payload.update({
              collection: 'push-notification-subscriptions',
              id: deviceRowId,
              data,
            });
            return false;
          }
        }

        // A phone whose notifications are off has no use for a new subscription: nothing would
        // be sent to it. It gets one once they are on, through the same path.
        if (!notificationsEnabled) return undefined;

        // Nothing to claim. A concurrent registration can still take the token
        // between the lookup above and this create; that one fails on the unique
        // index and the retry finds the row it created.
        await payload.create({ collection: 'push-notification-subscriptions', data });

        // Only after the row exists: a welcome push is sent below on the strength of
        // this flag, and claiming a successful subscription that was never stored is
        // exactly the lie this endpoint used to tell.
        return true;
      };

      let stored: boolean | undefined = false;

      try {
        stored = await persistSubscription();
        logger.debug('Token registered', {
          'user.id': payloadUser.id,
          'subscription.is_new': stored === true,
          'subscription.is_stored': stored !== undefined,
        });
      } catch (firstAttemptError: unknown) {
        const firstMessage =
          firstAttemptError instanceof Error
            ? firstAttemptError.message
            : String(firstAttemptError);

        // With the upsert above, the remaining race is the create: two registrations
        // for a token nobody holds yet, one of which loses on the unique index.
        // Writing again off a fresh read is the recovery - by now the winner's row
        // exists, so this attempt claims it instead of creating a second one.
        try {
          stored = await persistSubscription();
          logger.warn('The first registration write lost a race, the retry stored it', {
            'user.id': payloadUser.id,
            'error.message': firstMessage,
          });
        } catch (error: unknown) {
          const message = error instanceof Error ? error.message : String(error);

          // Two registrations for the same token can race here and one loses. That is
          // harmless as long as *this user's* subscription exists afterwards, so check
          // before deciding. The user filter matters: `token` is unique, so two accounts
          // registering the same device concurrently produce a duplicate-key error for
          // the loser, and a token-only query would happily match the winner's row and
          // report success for a subscription that was never stored for this user.
          // Anything else is a real failure and must not be reported as success either:
          // the client sets "registered" on a resolved call, so swallowing this left
          // users believing push was on while no subscription existed - silently,
          // permanently, and with a "you have successfully subscribed" push to confirm it.
          let isPersisted = false;
          try {
            const persisted = await payload.find({
              collection: 'push-notification-subscriptions',
              where: {
                and: [{ token: { equals: input.token } }, { user: { equals: payloadUser.id } }],
              },
              limit: 1,
            });
            isPersisted = persisted.totalDocs > 0;
          } catch (verificationError: unknown) {
            logger.error('Could not verify the subscription after a failed write', {
              error: verificationError,
              'user.id': payloadUser.id,
            });
          }

          if (!isPersisted) {
            logger.error('Failed to store the push subscription', {
              'user.id': payloadUser.id,
              'error.message': message,
            });
            throw new TRPCError({
              code: 'INTERNAL_SERVER_ERROR',
              message: 'Failed to store push subscription',
            });
          }

          logger.warn('The registration write lost a race, but the subscription exists', {
            'user.id': payloadUser.id,
            'error.message': message,
          });
        }
      }

      // Send welcome confirmation push notification ONLY when creating a brand new subscription
      if (stored === true) {
        try {
          const { sendNotificationToSubscription } =
            await import('@/lib/push/send-notification-to-subscription');
          const targetLocale: 'de' | 'fr' | 'en' =
            ctx.locale === 'fr' || ctx.locale === 'en' ? ctx.locale : 'de';
          const welcomeMessages: Record<'de' | 'fr' | 'en', string> = {
            de: 'Du hast dich erfolgreich für Push-Benachrichtigungen angemeldet.',
            fr: 'Vous vous êtes inscrit avec succès aux notifications push.',
            en: 'You have successfully subscribed to push notifications.',
          };
          const bodyText = welcomeMessages[targetLocale];

          const result = await sendNotificationToSubscription(
            { platform: input.platform, token: input.token },
            bodyText,
            '/app/settings',
          );
          logger.debug('Welcome notification sent', {
            'user.id': payloadUser.id,
            'notification.result': result,
          });
        } catch (pushError) {
          logger.warn('Failed to send the welcome notification', {
            error: pushError,
            'user.id': payloadUser.id,
          });
        }
      }

      return { success: true, isStored: stored !== undefined };
    }),

  unregisterDevice: trpcBaseProcedure
    .input(
      z.object({
        token: z.string().min(1),
        platform: z.enum(['ios', 'android']),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      logger.debug('Unregistering a device', { 'device.platform': input.platform });

      const payload = await getPayload({ config });
      const payloadUser = await getPayloadUserFromNextAuthUser(payload, ctx.user);

      if (!payloadUser) {
        logger.warn('Device unregistration rejected, the user was not found');
        throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found' });
      }

      const deleted = await payload.delete({
        collection: 'push-notification-subscriptions',
        where: {
          and: [
            { token: { equals: input.token } },
            { platform: { equals: input.platform } },
            { user: { equals: payloadUser.id } },
          ],
        },
      });

      logger.debug('Device unregistered', {
        'user.id': payloadUser.id,
        'subscription.removed.count': deleted.docs.length,
      });
      return { success: true };
    }),

  /**
   * Ends every subscription the signed-in user holds on this device, native and web, so a
   * shared phone stops receiving their chats once they log out. Keyed on the device id rather
   * than the token: the page does not know the native token, and the id is on every row a
   * registration has touched since #1427. Called before the sign out, while the session that
   * proves ownership still exists.
   */
  releaseDevice: trpcBaseProcedure
    .input(z.object({ deviceId: z.string().trim().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const payload = await getPayload({ config });
      const payloadUser = await getPayloadUserFromNextAuthUser(payload, ctx.user);

      if (!payloadUser) {
        logger.warn('Device release rejected, the user was not found');
        throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found' });
      }

      const deleted = await payload.delete({
        collection: 'push-notification-subscriptions',
        where: {
          and: [{ user: { equals: payloadUser.id } }, { deviceId: { equals: input.deviceId } }],
        },
      });

      logger.debug('Device released', {
        'user.id': payloadUser.id,
        'subscription.removed.count': deleted.docs.length,
      });
      return { success: true };
    }),

  /**
   * Whether a phone of the signed-in user takes push through the native app. Nothing is sent to
   * find out: the app registers its token again on every launch and resume, which renews
   * `lastUsedAt` and `notificationsEnabled`, and a send that meets an uninstalled app deletes the
   * row. A token the app has not renewed for a month counts as gone, the age Firebase itself
   * calls stale. A phone whose notifications are off in its settings is reported apart, since
   * nothing reaches it until they are turned back on.
   */
  getPhonePushStatus: trpcBaseProcedure.query(async ({ ctx }) => {
    const payload = await getPayload({ config });
    const payloadUser = await getPayloadUserFromNextAuthUser(payload, ctx.user);
    if (!payloadUser) return { hasActivePhone: false, hasPhoneWithNotificationsOff: false };

    const { docs } = await payload.find({
      collection: 'push-notification-subscriptions',
      where: {
        and: [
          { user: { equals: payloadUser.id } },
          { platform: { in: ['ios', 'android'] } },
          {
            lastUsedAt: { greater_than: new Date(Date.now() - PUSH_DEVICE_STALE_MS).toISOString() },
          },
        ],
      },
      pagination: false,
      depth: 0,
      select: { notificationsEnabled: true },
    });
    // Rows from app builds that never reported it have no value, and those only registered
    // while notifications were on.
    const phonesOn = docs.filter((device) => device.notificationsEnabled !== false).length;
    const phonesOff = docs.length - phonesOn;

    logger.debug('Phone push status read', {
      'user.id': payloadUser.id,
      'device.count': phonesOn,
      'device.notifications_off.count': phonesOff,
    });
    return { hasActivePhone: phonesOn > 0, hasPhoneWithNotificationsOff: phonesOff > 0 };
  }),

  sendWebPushNotification: trpcAdminProcedure
    .input(
      z.object({
        subscription: PushSubscriptionSchema,
        message: z.string(),
        url: z.string().optional(),
        userId: z.string().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const { sendNotificationToSubscription } =
        await import('@/lib/push/send-notification-to-subscription');
      return sendNotificationToSubscription(
        input.subscription,
        input.message,
        input.url,
        input.userId,
      );
    }),
});
