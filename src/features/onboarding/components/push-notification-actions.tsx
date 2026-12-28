import { Button } from '@/components/ui/buttons/button';
import {
  PushError,
  turnOnPushText,
  WhyPush,
  WithoutPushNotice,
} from '@/features/onboarding/components/push-step-texts';
import type React from 'react';

interface PushNotificationActionsProperties {
  locale: 'de' | 'fr' | 'en';
  isSubscribed: boolean;
  isLoading: boolean;
  errorMessage: string | undefined;
  /** a denied permission; any other error leaves the button on for a retry */
  isBlocked: boolean;

  onSubscribe: () => Promise<boolean>;
  onContinue: () => void;
}

export const PushNotificationActions: React.FC<PushNotificationActionsProperties> = ({
  locale,
  isSubscribed,
  isLoading,
  errorMessage,
  isBlocked,
  onSubscribe,
  onContinue,
}) => {
  const handleClick = async (): Promise<void> => {
    if (isSubscribed || (await onSubscribe())) onContinue();
  };

  return (
    <div className="flex flex-col">
      <WhyPush locale={locale} />

      {errorMessage === undefined ? (
        <WithoutPushNotice locale={locale} />
      ) : (
        <PushError>{errorMessage}</PushError>
      )}

      <Button
        variant="primary"
        size="touch"
        className="mt-4 w-full"
        onClick={() => void handleClick()}
        disabled={isLoading || isBlocked}
      >
        {isLoading && (
          <div className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-white border-t-transparent" />
        )}
        {turnOnPushText[locale]}
      </Button>
    </div>
  );
};
