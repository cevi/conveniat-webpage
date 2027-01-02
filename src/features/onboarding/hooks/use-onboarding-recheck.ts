'use client';
import { resumeOfflineDownload } from '@/hooks/use-offline-download';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { syncAllOfflineData } from '@/lib/chat-sync';
import { flushPersonalData } from '@/lib/flush-personal-data';
import { ONBOARDING_COMPLETE_KEY } from '@/lib/onboarding-complete';
import { readPreference, writePreference } from '@/lib/preferences';
import { useTRPC } from '@/trpc/client';
import type { Locale } from '@/types/types';
import { Cookie } from '@/types/types';
import { replaceLocation } from '@/utils/assign-location';
import { isCookieTrue } from '@/utils/cookie-utils';
import { expiredSessionEntrypoint } from '@/utils/expired-session-entrypoint';
import { getPushSubscription } from '@/utils/push-notifications/push-manager-utils';
import {
  restoreLostPushSubscription,
  unsubscribeFromPushNotifications,
} from '@/utils/push-notifications/push-subscription';
import { fetchSessionUser } from '@/utils/session-verdict';
import { isNativeAppWebView } from '@/utils/standalone-check';
import { useSession } from 'next-auth/react';
import { useEffect, useEffectEvent, useRef } from 'react';

import { useIsRestoring, useMutation, useQueryClient } from '@tanstack/react-query';

/** How often a web app tells the server that its push subscription is still in use. */
const PUSH_CHECK_IN_INTERVAL_MS = 24 * 60 * 60 * 1000;

/** How long the start of the app has the connection for itself before the download goes on. */
const RESUME_DOWNLOAD_DELAY_MS = 5000;

const isOnboardingComplete = (): boolean => {
  try {
    return localStorage.getItem(ONBOARDING_COMPLETE_KEY) === 'true';
  } catch {
    return false;
  }
};

/**
 * The onboarding's start-up checks, run in the background of the app.
 *
 * A start whose onboarding is done skips the entrypoint (see `EntrypointFastPath`), so the
 * checks it ran on every start run here instead, without holding up the app:
 *
 * - **Session.** A logged-in user whose session has expired goes back to the entrypoint, which
 *   shows the login. Only the server's own answer counts: on wifi without an uplink the service
 *   worker answers from its cache, and the check waits until the network answers again, so a
 *   bad connection never logs anybody out. A start from the saved dashboard begins with the
 *   cached session; when the server's names other groups or another name, the page takes it.
 * - **Push.** An installed web app that still has the permission but lost its subscription is
 *   subscribed again right away, unless the user turned push off (`web-push-opted-out`). One
 *   that still has its subscription checks in once a day instead, so the admin panel can tell a
 *   device in use from one that is gone. Withdrawn permission brings no step back: the push
 *   step shows once.
 * - **Offline download.** One the user started and that was cut short goes on here, on every
 *   start and whenever the connection returns, until its pages and its data are there.
 */
export const useOnboardingRecheck = (locale: Locale): void => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: session, update } = useSession();
  const isOnline = useOnlineStatus();
  const isRestoring = useIsRestoring();
  const hasCheckedSession = useRef(false);
  const hasCheckedPushSubscription = useRef(false);
  const { mutateAsync: confirmPushSubscription } = useMutation(
    trpc.pushTracking.confirmWebPushSubscription.mutationOptions(),
  );

  const takeServerSession = useEffectEvent((serverUser: unknown): void => {
    if (session?.user === undefined) return;
    if (JSON.stringify(session.user) !== JSON.stringify(serverUser)) void update();
  });

  useEffect(() => {
    // The way out leaves the page, and a restore cut off by that could not give the programme of an
    // older version a record of its own, see `createQueryPersister`.
    if (isRestoring) return;
    if (!isOnline || hasCheckedSession.current || !isOnboardingComplete()) return;
    if (isCookieTrue(Cookie.HAS_SKIPPED_AUTH)) return;

    let isCancelled = false;
    void fetchSessionUser().then((user) => {
      if (isCancelled || user === undefined) return;
      hasCheckedSession.current = true;
      if (user !== null) {
        takeServerSession(user);
        return;
      }
      // the same way out as a 401 from tRPC; it also forgets that the onboarding is done
      flushPersonalData({ keepUnsentChatMessages: true });
      replaceLocation(expiredSessionEntrypoint());
    });
    return (): void => {
      isCancelled = true;
    };
  }, [isOnline, isRestoring]);

  useEffect(() => {
    if (!isOnline) return;
    const timer = setTimeout(
      () => resumeOfflineDownload(() => syncAllOfflineData({ trpc, queryClient })),
      RESUME_DOWNLOAD_DELAY_MS,
    );
    return (): void => clearTimeout(timer);
  }, [isOnline, trpc, queryClient]);

  useEffect(() => {
    if (!isOnline || hasCheckedPushSubscription.current || !isOnboardingComplete()) return;
    if (isNativeAppWebView()) return;
    // without a session the server stores nothing
    if (isCookieTrue(Cookie.HAS_SKIPPED_AUTH)) return;

    hasCheckedPushSubscription.current = true;
    const restoreOrCheckIn = async (): Promise<void> => {
      if (readPreference('web-push-opted-out')) {
        // left behind when the app was closed or the step skipped while a subscribe was running
        if ((await getPushSubscription()) !== undefined) await unsubscribeFromPushNotifications();
        return;
      }
      // storing a restored subscription renews it on the server as well
      let isRestored = await restoreLostPushSubscription(locale);
      if (!isRestored) {
        const lastCheckIn = readPreference('web-push-checked-in-at');
        if (Date.now() - lastCheckIn < PUSH_CHECK_IN_INTERVAL_MS) return;
        const subscription = await getPushSubscription();
        if (subscription === undefined) return;
        const { confirmed } = await confirmPushSubscription(
          subscription.toJSON() as Parameters<typeof confirmPushSubscription>[0],
        );
        // the user may have turned push off while the check-in was on its way
        if (!confirmed && !readPreference('web-push-opted-out')) {
          // The server has no row for it: a send found the endpoint expired, or an admin
          // removed the device. A browser that is in use subscribes afresh, with an endpoint
          // that works, instead of staying silent while its switch still shows push as on.
          await subscription.unsubscribe();
          isRestored = await restoreLostPushSubscription(locale);
        }
      }
      // Subscribing can take seconds on a bad connection. A user who turned push off in the
      // meantime found nothing to unsubscribe, so the restore takes itself back.
      if (isRestored && readPreference('web-push-opted-out')) {
        await unsubscribeFromPushNotifications();
      }
      writePreference('web-push-checked-in-at', Date.now());
    };
    restoreOrCheckIn().catch((error: unknown) => {
      console.warn('Failed to restore or check in the push subscription', error);
    });
  }, [isOnline, locale, confirmPushSubscription]);
};
