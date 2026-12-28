'use client';

import {
  ANSWER_TIMEOUT_MS,
  pushFailedText,
} from '@/features/onboarding/components/native-push-subscription-manager';
import { PushNotificationActions } from '@/features/onboarding/components/push-notification-actions';
import type React from 'react';
import { useEffect, useState } from 'react';

const nothing = (): void => {};

/**
 * The last part of turning push on in the native app: the phone allows it, and our server has to
 * store its token before anything arrives. Waits for that, and offers another try when it failed
 * or takes too long.
 */
export const NativePushRegistration: React.FC<{
  locale: 'de' | 'fr' | 'en';
  hasFailed: boolean;
  onRetry: () => void;
}> = ({ locale, hasFailed, onRetry }) => {
  const [isLate, setIsLate] = useState(false);
  const isWaiting = !hasFailed && !isLate;

  useEffect(() => {
    if (!isWaiting) return;
    const timer = setTimeout(() => setIsLate(true), ANSWER_TIMEOUT_MS);
    return (): void => clearTimeout(timer);
  }, [isWaiting]);

  return (
    <PushNotificationActions
      locale={locale}
      isSubscribed={false}
      isLoading={isWaiting}
      errorMessage={isWaiting ? undefined : pushFailedText[locale]}
      isBlocked={false}
      onSubscribe={() => {
        setIsLate(false);
        onRetry();
        return Promise.resolve(false);
      }}
      onContinue={nothing}
    />
  );
};
