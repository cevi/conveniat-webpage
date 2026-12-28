'use client';

import { useNativePushState } from '@/components/native-push-provider';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/buttons/button';
import { Card } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { ListRow } from '@/components/ui/list-row';
import { NativePushRegistration } from '@/features/onboarding/components/native-push-registration';
import { PushNotificationSubscriptionManager } from '@/features/onboarding/components/push-notification-subscription-manager';
import { continueWithoutPushText } from '@/features/onboarding/components/push-step-texts';
import { isPushReminderDue } from '@/features/onboarding/utils/push-reminder-due';
import { useAuthStatus } from '@/hooks/use-auth-status';
import { usePreference } from '@/hooks/use-preference';
import { usePushNotificationState } from '@/hooks/use-push-notification-state';
import { writePreference } from '@/lib/preferences';
import type { Locale, StaticTranslationString } from '@/types/types';
import { isNativeAppWebView } from '@/utils/standalone-check';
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
 * The row on Home for a logged-in user without push: what they miss, and a sheet with the push
 * step of the onboarding. It stays until push is on or they go on without it, see
 * {@link isPushReminderDue}. A guest cannot receive push and sees no row.
 */
export const PushReminder: React.FC<{ locale: Locale }> = ({ locale }) => {
  const authStatus = useAuthStatus();
  const { isOff, native } = usePushState(locale);
  const declinedAt = usePreference('push-reminder-declined-at');
  const [isOpen, setIsOpen] = useState(false);

  // Also after a detour through the phone's settings, where nothing in the sheet is tapped.
  if (isOpen && native?.isAllowed === true && native.isRegistered) setIsOpen(false);

  // A browser has the subscription before the server stored it, so the sheet stays until it is done.
  const isVisible =
    authStatus === 'authenticated' &&
    (isOpen || (isOff && isPushReminderDue(declinedAt, new Date())));
  if (!isVisible) return <></>;

  const continueWithoutPush = (): void => {
    // without this the app subscribes a browser that still holds the permission on its next start
    writePreference('web-push-opted-out', true);
    writePreference('push-reminder-declined-at', Date.now());
    setIsOpen(false);
  };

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

      <BottomSheet
        open={isOpen}
        onOpenChange={setIsOpen}
        title={pushIsOffText[locale]}
        footer={
          <Button variant="quiet" size="touch" className="w-full" onClick={continueWithoutPush}>
            {continueWithoutPushText[locale]}
          </Button>
        }
      >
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
