import type { PushOnDevice } from '@/features/settings/hooks/use-push-on-device';
import type { StaticTranslationString } from '@/types/types';

/** The name of the push settings, on their row in Einstellungen and as the title of their page. */
export const pushSettingsTitle: StaticTranslationString = {
  de: 'Push-Benachrichtigungen',
  en: 'Push Notifications',
  fr: 'Notifications push',
};

/** The line below a push setting: what push is on this device, or what it is for until known. */
export const pushOnDeviceText: Record<PushOnDevice, StaticTranslationString> = {
  on: {
    de: 'Auf diesem Gerät an',
    en: 'Turned on for this device',
    fr: 'Activé sur cet appareil',
  },
  off: {
    de: 'Auf diesem Gerät aus',
    en: 'Turned off for this device',
    fr: 'Désactivé sur cet appareil',
  },
  signedOut: {
    de: 'Bitte anmelden für Push-Benachrichtigungen',
    en: 'Please sign in for Push Notifications',
    fr: 'Veuillez vous connecter pour les notifications push',
  },
  unsupported: {
    de: 'Nicht unterstützt',
    en: 'Not supported',
    fr: 'Non supporté',
  },
  unknown: {
    de: 'Wichtige Updates zum Lager',
    en: 'Important updates about the camp',
    fr: 'Mises à jour importantes sur le camp',
  },
};
