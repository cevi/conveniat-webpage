import { buttonVariants } from '@/components/ui/buttons/button';
import { environmentVariables } from '@/config/environment-variables';
import { WithoutPushNotice } from '@/features/onboarding/components/push-step-texts';
import type { StaticTranslationString } from '@/types/types';
import { isIosDevice } from '@/utils/browser-detection';
import { isPWAStandalone } from '@/utils/standalone-check';
import { cn } from '@/utils/tailwindcss-override';
import { ExternalLink } from 'lucide-react';
import type React from 'react';

const getTheAppText: StaticTranslationString = {
  de: 'Hier im Browser kommt kein Push an. Lade die App und schalte Push dort ein.',
  en: 'Push does not reach you here in the browser. Get the app and turn on push there.',
  fr: 'Le push n’arrive pas ici dans le navigateur. Télécharge l’app et active le push dans l’app.',
};

const appStoreText: StaticTranslationString = {
  de: 'Im App Store laden',
  en: 'Get it on the App Store',
  fr: 'Sur l’App Store',
};

const homeScreenText: StaticTranslationString = {
  de: 'Hier geht Push nur, wenn die App auf dem Home-Bildschirm liegt: Tippe auf «Teilen», dann auf «Zu Home-Bildschirm hinzufügen».',
  en: 'Here, push only works once the app is on your Home Screen: tap “Share”, then “Add to Home Screen”.',
  fr: 'Ici, le push ne marche que si l’app est sur l’écran d’accueil : touche « Partager », puis « Sur l’écran d’accueil ».',
};

const notSupportedBrowserText: StaticTranslationString = {
  en: 'This browser does not support push.',
  de: 'Dieser Browser unterstützt kein Push.',
  fr: 'Ce navigateur ne prend pas en charge le push.',
};

const notSupportedDeviceText: StaticTranslationString = {
  en: 'This device does not support push.',
  de: 'Dieses Gerät unterstützt kein Push.',
  fr: 'Cet appareil ne prend pas en charge le push.',
};

/**
 * The push step where the browser takes no push: why, and the way to an app that does. The step's
 * own "Ohne Push weiter" leads on.
 */
export const PushNotificationNotSupported: React.FC<{ locale: 'de' | 'fr' | 'en' }> = ({
  locale,
}) => {
  const isStandalone = isPWAStandalone();
  const isIosBrowser = !isStandalone && isIosDevice();
  const appStoreUrl = isIosBrowser ? environmentVariables.NEXT_PUBLIC_APP_STORE_URL : undefined;

  let reason = isStandalone ? notSupportedDeviceText : notSupportedBrowserText;
  if (isIosBrowser) reason = appStoreUrl === undefined ? homeScreenText : getTheAppText;

  return (
    <div className="flex flex-col gap-4">
      <WithoutPushNotice locale={locale}>{reason[locale]}</WithoutPushNotice>
      {appStoreUrl !== undefined && (
        <a
          href={appStoreUrl}
          target="_blank"
          rel="noreferrer"
          className={cn(buttonVariants({ variant: 'primary', size: 'touch' }), 'w-full')}
        >
          <ExternalLink aria-hidden="true" />
          {appStoreText[locale]}
        </a>
      )}
    </div>
  );
};
