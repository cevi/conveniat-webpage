import type { StaticTranslationString } from '@/types/types';

/**
 * Where the app sends a user whose session has expired. The parameter keeps the onboarding on
 * the login even when the network does not answer: otherwise it lets the user into the cached
 * app, the app sends them back here once the network answers, and on flaky wifi that repeats.
 */
export const SESSION_EXPIRED_ENTRYPOINT = '/entrypoint?session=expired';

export const offlineContentTitle: StaticTranslationString = {
  en: 'Offline Content',
  de: 'Offline-Inhalte',
  fr: 'Contenu hors ligne',
};

export const offlineContentDescription: StaticTranslationString = {
  en: 'Do you want to download all maps and pages seamlessly for offline use? This might take a while.',
  de: 'Möchtest du alle Karten und Seiten herunterladen, damit sie auch ohne Netz da sind? Das kann eine Weile dauern.',
  fr: 'Veux-tu télécharger toutes les cartes et pages pour les avoir aussi sans réseau ? Cela peut prendre un moment.',
};

export const offlineContentDownloadButton: StaticTranslationString = {
  en: 'Download',
  de: 'Herunterladen',
  fr: 'Télécharger',
};

export const offlineContentPreparing: StaticTranslationString = {
  en: 'Getting ready...',
  de: 'Wird vorbereitet...',
  fr: 'Préparation...',
};

export const offlineContentNotNowButton: StaticTranslationString = {
  en: 'Not now',
  de: 'Nicht jetzt',
  fr: 'Pas maintenant',
};

export const offlineContentDownloading: StaticTranslationString = {
  en: 'Downloading...',
  de: 'Wird heruntergeladen...',
  fr: 'Téléchargement...',
};

export const offlineContentSuccess: StaticTranslationString = {
  en: 'Download complete!',
  de: 'Download abgeschlossen!',
  fr: 'Téléchargement terminé!',
};

export const offlineContentError: StaticTranslationString = {
  en: 'The download did not finish. Try again with a good connection, or later in the settings.',
  de: 'Der Download wurde nicht fertig. Versuche es mit gutem Netz nochmals oder später in den Einstellungen.',
  fr: 'Le téléchargement ne s’est pas terminé. Réessaie avec une bonne connexion, ou plus tard dans les réglages.',
};

export const offlineContentServiceWorkerError: StaticTranslationString = {
  en: 'Offline mode is currently unavailable.',
  de: 'Der Offline-Modus ist derzeit nicht verfügbar.',
  fr: 'Le mode hors ligne est actuellement indisponible.',
};

export const offlineContentRetryButton: StaticTranslationString = {
  en: 'Retry',
  de: 'Erneut versuchen',
  fr: 'Réessayer',
};

export const offlineContentBackgroundButton: StaticTranslationString = {
  en: 'Continue in the background',
  de: 'Im Hintergrund weiterladen',
  fr: 'Continuer en arrière-plan',
};
