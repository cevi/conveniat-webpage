'use client';

import { NativePushSubscriptionManager } from '@/features/onboarding/components/native-push-subscription-manager';
import { PushNotificationActions } from '@/features/onboarding/components/push-notification-actions';
import { PushNotificationNotSupported } from '@/features/onboarding/components/push-notification-not-supported';
import { usePushNotificationState } from '@/hooks/use-push-notification-state';
import { isNativeAppWebView } from '@/utils/standalone-check';

import type React from 'react';
import { useSyncExternalStore } from 'react';

const noopUnsubscribe = (): undefined => undefined;
const subscribeToNothing = (): (() => void) => noopUnsubscribe;
const getServerIsNative = (): boolean => false;

/**
 * PushNotificationManager is a React component that manages push notifications.
 * Routes to native push handling when running inside the KonektaApp WebView,
 * and falls back to Web Push for browser-based installs.
 */
export const PushNotificationSubscriptionManager: React.FC<{
  callback: () => void;
  locale: 'de' | 'fr' | 'en';
  /** where push was turned on, for the device list in the admin panel */
  registrationSource?: '/entrypoint';
}> = ({ callback, locale, registrationSource }) => {
  const isNative = useSyncExternalStore(subscribeToNothing, isNativeAppWebView, getServerIsNative);

  // Always call the web push hook so hook call order is stable across renders.
  // The result is intentionally unused in native mode.
  const {
    isChecked,
    isSupported,
    isSubscribed,
    isLoading,
    errorMessage,
    isBlocked,
    toggleSubscription,
  } = usePushNotificationState({
    ...(registrationSource !== undefined && { registrationSource }),
    locale,
  });

  if (isNative) {
    return <NativePushSubscriptionManager callback={callback} locale={locale} />;
  }

  if (isChecked && !isSupported) return <PushNotificationNotSupported locale={locale} />;

  return (
    <PushNotificationActions
      locale={locale}
      isSubscribed={isSubscribed}
      isLoading={isLoading || !isChecked}
      errorMessage={errorMessage}
      isBlocked={isBlocked}
      onSubscribe={toggleSubscription}
      onContinue={callback}
    />
  );
};
