'use client';

import { useNativePushState } from '@/components/native-push-provider';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Card } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { ListRow } from '@/components/ui/list-row';
import { NativePushRegistration } from '@/features/onboarding/components/native-push-registration';
import { PushNotificationSubscriptionManager } from '@/features/onboarding/components/push-notification-subscription-manager';
import { useAuthStatus } from '@/hooks/use-auth-status';
import { usePushNotificationState } from '@/hooks/use-push-notification-state';
import { useTRPC } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { isNativeAppWebView } from '@/utils/standalone-check';
import { useQuery } from '@tanstack/react-query';
import { BellOff, ChevronRight } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';

const pushIsOffText: StaticTranslationString = {
  de: 'Push ist aus',
  en: 'Push is off',
  fr: 'Le push est désactivé',
};

const missedWarningsText: StaticTranslationString = {
  de: 'Du verpasst Warnungen im Notfall',
  en: 'You miss warnings in an emergency',
  fr: 'Tu rates les alertes en cas d’urgence',
};

interface PushState {
  /** Push is known to be off on this device. False until the browser or the app answered. */
  isOff: boolean;
  /** Set in the native app, where the phone and our server both have to agree to push. */
  native?: { isAllowed: boolean; isRegistered: boolean; hasFailed: boolean };
}

const usePushState = (locale: Locale): PushState => {
  const { isChecked, isSubscribed } = usePushNotificationState({ locale });
  const { status, isOptedOut, isRegisteredOnBackend, hasRegistrationFailed } = useNativePushState();

  // read only after the check, which runs in the browser, so the first render matches the server's
  if (!isChecked) return { isOff: false };
  if (!isNativeAppWebView()) return { isOff: !isSubscribed };

  const isAllowed = status === 'granted' && !isOptedOut;
  return {
    isOff: status !== 'unknown' && (!isAllowed || hasRegistrationFailed),
    native: { isAllowed, isRegistered: isRegisteredOnBackend, hasFailed: hasRegistrationFailed },
  };
};

// the app answers with its token, which registers the phone with our server
const askAppForToken = (): void => globalThis.AppWebViewNativePush?.getStatus();

/**
 * Whether a browser without push belongs to somebody whose phone gets it through the app, so they
 * miss nothing. True while the answer is on its way, and false when none comes, like offline.
 */
const useIsPushOnPhone = (isAsked: boolean): boolean => {
  const trpc = useTRPC();
  const { data, isLoading } = useQuery(
    trpc.nativePush.getPhonePushStatus.queryOptions(undefined, {
      enabled: isAsked,
      staleTime: 1000 * 60 * 10,
      refetchOnWindowFocus: false,
    }),
  );
  return isLoading || data?.hasActivePhone === true;
};

/**
 * The row on Home for a logged-in user without push: what they miss, and a sheet with the push
 * step of the onboarding. It stays until push is on and cannot be dismissed, because warnings in
 * an emergency arrive by push. The app works without push all the same, as the stores require. A
 * guest cannot receive push and sees no row.
 */
export const PushReminder: React.FC<{ locale: Locale }> = ({ locale }) => {
  const isLoggedIn = useAuthStatus() === 'authenticated';
  const { isOff, native } = usePushState(locale);
  const isBrowserWithoutPush = isLoggedIn && isOff && native === undefined;
  const isPushOnPhone = useIsPushOnPhone(isBrowserWithoutPush);
  const [isOpen, setIsOpen] = useState(false);

  // Also after a detour through the phone's settings, where nothing in the sheet is tapped.
  if (isOpen && native?.isAllowed === true && native.isRegistered) setIsOpen(false);

  // A browser has the subscription before the server stored it, so the sheet stays until it is done.
  const isMissingPush = isOff && !(isBrowserWithoutPush && isPushOnPhone);
  if (!isLoggedIn || !(isOpen || isMissingPush)) return <></>;

  const finish = (): void => {
    if (native === undefined) setIsOpen(false);
    else askAppForToken();
  };

  return (
    <>
      <Card>
        <ListRow aria-haspopup="dialog" onClick={() => setIsOpen(true)}>
          <IconTile icon={BellOff} />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] leading-5 font-semibold text-green-900">
              {pushIsOffText[locale]}
            </span>
            <span className="mt-px block text-[13px] leading-[18px] text-green-700">
              {missedWarningsText[locale]}
            </span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-green-500" aria-hidden="true" />
        </ListRow>
      </Card>

      <BottomSheet open={isOpen} onOpenChange={setIsOpen} title={pushIsOffText[locale]}>
        {native?.isAllowed === true ? (
          <NativePushRegistration
            locale={locale}
            hasFailed={native.hasFailed}
            onRetry={askAppForToken}
          />
        ) : (
          <PushNotificationSubscriptionManager callback={finish} locale={locale} />
        )}
      </BottomSheet>
    </>
  );
};
