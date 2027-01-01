import type { StaticTranslationString } from '@/types/types';

export const errorMessageTranslation: StaticTranslationString = {
  de: 'Es ist ein Fehler aufgetreten',
  en: 'Something went wrong',
  fr: "Une erreur s'est produite",
};

export const offlineTitleTranslation: StaticTranslationString = {
  de: 'Sie sind offline',
  en: 'You are offline',
  fr: 'Vous êtes hors ligne',
};

export const connectionLostTitleTranslation: StaticTranslationString = {
  de: 'Verbindung unterbrochen',
  en: 'Connection lost',
  fr: 'Connexion interrompue',
};

export const connectionLostDescriptionTranslation: StaticTranslationString = {
  de: 'Die Seite konnte nicht vollständig geladen werden. Prüfe deine Internetverbindung und versuche es erneut.',
  en: 'The page could not be loaded completely. Check your internet connection and try again.',
  fr: "La page n'a pas pu être chargée entièrement. Vérifie ta connexion Internet et réessaie.",
};

/** The short form of trying again, for the button of a toast. */
export const tryAgainTranslation: StaticTranslationString = {
  de: 'Nochmals',
  en: 'Try again',
  fr: 'Réessayer',
};

export const retryButtonTranslation: StaticTranslationString = {
  de: 'Erneut versuchen',
  en: 'Try Again',
  fr: 'Réessayer',
};

/** A login that could not start, or that came back from Cevi.DB with an error. */
export const loginFailedTranslation: StaticTranslationString = {
  de: 'Die Anmeldung mit Cevi.DB hat nicht geklappt. Versuch es bitte noch einmal.',
  en: 'Signing in with Cevi.DB did not work. Please try again.',
  fr: 'La connexion avec Cevi.DB n’a pas abouti. Réessaie s’il te plaît.',
};

/** A login a full admin blocked. It names no reason, which only the full admins see. */
export const loginBlockedTranslation: StaticTranslationString = {
  de: 'Dein Zugang ist gesperrt. Du kannst dich deshalb nicht anmelden. Bei Fragen melde dich bei uns.',
  en: 'Your access is blocked, so you cannot log in. If you have questions, contact us.',
  fr: 'Ton accès est bloqué, tu ne peux donc pas te connecter. Si tu as des questions, contacte-nous.',
};

export const contactUsTranslation: StaticTranslationString = {
  de: 'Support kontaktieren',
  en: 'Contact support',
  fr: 'Contacter le support',
};

export const offlineLongTextTranslation: StaticTranslationString = {
  en: "It looks like you've lost your internet connection. Please check your network settings or try again later.",
  de: 'Es sieht so aus, als hätten Sie Ihre Internetverbindung verloren. Bitte überprüfen Sie Ihre Netzwerkeinstellungen oder versuchen Sie es später erneut.',
  fr: 'Il semble que vous ayez perdu votre connexion Internet. Veuillez vérifier vos paramètres réseau ou réessayer plus tard.',
};

export const noConnectionTranslation: StaticTranslationString = {
  de: 'Keine Verbindung. Versuche es erneut, sobald du wieder Empfang hast.',
  en: 'No connection. Try again once you have signal.',
  fr: 'Pas de connexion. Réessaie dès que tu as du réseau.',
};

export const invalidInputTranslation: StaticTranslationString = {
  de: 'Die Angaben sind ungültig. Lade die Seite neu und versuche es nochmals.',
  en: 'The input is invalid. Reload the page and try again.',
  fr: 'Les données sont invalides. Recharge la page et réessaie.',
};
