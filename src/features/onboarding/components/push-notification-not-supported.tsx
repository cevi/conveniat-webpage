import { Button } from '@/components/ui/buttons/button';
import { offlineContentNotNowButton } from '@/features/onboarding/onboarding-constants';
import type { StaticTranslationString } from '@/types/types';
import { isIosDevice } from '@/utils/browser-detection';
import { isPWAStandalone } from '@/utils/standalone-check';
import { BellOff } from 'lucide-react';
import type React from 'react';

const notSupportedBrowserText: StaticTranslationString = {
  en: 'Push notifications are not supported in this browser.',
  de: 'Push-Benachrichtigungen werden in diesem Browser nicht unterstützt.',
  fr: 'Les notifications push ne sont pas prises en charge dans ce navigateur.',
};

const notSupportedDeviceText: StaticTranslationString = {
  en: 'Push notifications are not supported on this device.',
  de: 'Push-Benachrichtigungen werden auf diesem Gerät nicht unterstützt.',
  fr: 'Les notifications push ne sont pas prises en charge sur cet appareil.',
};

// Apple calls the home screen the «Home-Bildschirm», and its share sheet offers to add the page
// to it under «Zu Home-Bildschirm hinzufügen».
const notSupportedIosText: StaticTranslationString = {
  en: 'Push notifications are not supported in this browser. You will receive them once you add this page to your Home Screen.',
  de: 'Push-Benachrichtigungen werden in diesem Browser nicht unterstützt. Du erhältst sie, sobald du diese Seite zum Home-Bildschirm hinzufügst.',
  fr: 'Les notifications push ne sont pas prises en charge dans ce navigateur. Vous les recevrez dès que vous aurez ajouté cette page à l’écran d’accueil.',
};

/**
 * What a browser without push reads. An iPhone or an iPad has a way out of it — the page added
 * to the Home Screen receives push — which no other browser has (#2193).
 */
const notSupportedText = (locale: 'de' | 'fr' | 'en', isStandalone: boolean): string => {
  if (isStandalone) return notSupportedDeviceText[locale];
  if (isIosDevice()) return notSupportedIosText[locale];
  return notSupportedBrowserText[locale];
};

interface PushNotificationNotSupportedProperties {
  locale: 'de' | 'fr' | 'en';
  onSkip: () => void;
}

export const PushNotificationNotSupported: React.FC<PushNotificationNotSupportedProperties> = ({
  locale,
  onSkip,
}) => {
  const isStandalone = isPWAStandalone();

  return (
    <div className="flex flex-col gap-3">
      <div className="bg-quiet flex items-start gap-2.5 rounded-xl p-3 text-left text-[15px] leading-normal text-green-700">
        <BellOff className="text-conveniat-green mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <span>{notSupportedText(locale, isStandalone)}</span>
      </div>
      <Button variant="primary" size="touch" className="w-full" onClick={onSkip}>
        {offlineContentNotNowButton[locale]}
      </Button>
    </div>
  );
};
