import type { StaticTranslationString } from '@/types/types';

export const startAdminModeText: StaticTranslationString = {
  de: 'Admin-Login starten',
  en: 'Start admin login',
  fr: 'Démarrer la connexion admin',
};

export const endAdminModeText: StaticTranslationString = {
  de: 'Admin-Login beenden',
  en: 'End admin login',
  fr: 'Terminer la connexion admin',
};

/** Under the button on the login page and on the page that asks for admin mode. */
export const adminModeExplanation = (
  hours: number,
  idleMinutes: number,
): StaticTranslationString => ({
  de: `Du meldest dich dafür mit deinem Cevi.DB-Account an. Der Admin-Login endet spätestens nach ${hours} Stunden, oder schon früher, wenn du das Adminpanel ${idleMinutes} Minuten nicht verwendest. In der App bleibst du angemeldet.`,
  en: `You log in with your Cevi.DB account for it. The admin login ends after ${hours} hours at the latest, or earlier when you do not use the admin panel for ${idleMinutes} minutes. You stay logged in to the app.`,
  fr: `Tu te connectes pour cela avec ton compte Cevi.DB. La connexion admin se termine au plus tard après ${hours} heures, ou plus tôt si tu n’utilises pas le panneau d’administration pendant ${idleMinutes} minutes. Tu restes connecté·e à l’app.`,
});

export const adminModeNeededTitle: StaticTranslationString = {
  de: 'Admin-Login nötig',
  en: 'Admin login needed',
  fr: 'Connexion admin nécessaire',
};

export const adminModeNeededText: StaticTranslationString = {
  de: 'Das Adminpanel öffnet sich nur mit einem Admin-Login.',
  en: 'The admin panel opens with an admin login only.',
  fr: 'Le panneau d’administration ne s’ouvre qu’avec une connexion admin.',
};

/** The button in the header of every page of the admin panel, which opens the menu below. */
export const loggedInAsAdminText: StaticTranslationString = {
  de: 'Als Admin angemeldet',
  en: 'Logged in as admin',
  fr: 'Connecté·e comme admin',
};

/** In the menu of the button in the header. */
export const adminModeEndsText = (time: string, idleMinutes: number): StaticTranslationString => ({
  de: `Du wirst spätestens um ${time} Uhr abgemeldet, oder schon früher, wenn du das Adminpanel ${idleMinutes} Minuten nicht verwendest. In der App bleibst du angemeldet.`,
  en: `You are logged out at ${time} at the latest, or earlier when you do not use the admin panel for ${idleMinutes} minutes. You stay logged in to the app.`,
  fr: `Tu seras déconnecté·e au plus tard à ${time}, ou plus tôt si tu n’utilises pas le panneau d’administration pendant ${idleMinutes} minutes. Tu restes connecté·e à l’app.`,
});

export const couldNotEndAdminModeText: StaticTranslationString = {
  de: 'Der Admin-Login konnte nicht beendet werden. Versuche es nochmals.',
  en: 'The admin login could not be ended. Please try again.',
  fr: 'La connexion admin n’a pas pu être terminée. Réessaie.',
};

export const openInBrowserText: StaticTranslationString = {
  de: 'Das Adminpanel öffnest du im Browser, nicht in der App.',
  en: 'Open the admin panel in the browser, not in the app.',
  fr: 'Ouvre le panneau d’administration dans le navigateur, pas dans l’app.',
};

export const adminSessionsTitle: StaticTranslationString = {
  de: 'Offene Admin-Logins',
  en: 'Open admin logins',
  fr: 'Connexions admin ouvertes',
};

export const adminSessionsIntro: StaticTranslationString = {
  de: 'Jeder Admin-Login hat mit einer eigenen Anmeldung bei der Cevi.DB begonnen. Beende einen, den du nicht kennst oder nicht mehr brauchst: er verliert seine Rechte sofort, die Anmeldung in der App bleibt.',
  en: 'Each admin login began with a Cevi.DB login of its own. End one you do not recognise or no longer need: it loses its rights at once, the login to the app stays.',
  fr: 'Chaque connexion admin a commencé par sa propre connexion à Cevi.DB. Termine celle que tu ne reconnais pas ou dont tu n’as plus besoin : elle perd ses droits tout de suite, la connexion à l’app reste.',
};

export const allAdminSessionsIntro: StaticTranslationString = {
  de: 'Als Full Admin siehst du die offenen Admin-Logins aller. Beendest du den Admin-Login einer anderen Person, steht dein Name im Protokoll.',
  en: 'As a full admin you see everybody’s open admin logins. If you end somebody else’s admin login, the audit log names you.',
  fr: 'En tant que full admin, tu vois les connexions admin ouvertes de tout le monde. Si tu termines la connexion admin d’une autre personne, le journal d’audit indique ton nom.',
};

export const noAdminSessionsText: StaticTranslationString = {
  de: 'Kein offener Admin-Login.',
  en: 'No open admin login.',
  fr: 'Aucune connexion admin ouverte.',
};

export const adminSessionColumns: Record<
  'person' | 'started' | 'lastUsed' | 'endsAt' | 'country' | 'action',
  StaticTranslationString
> = {
  person: { de: 'Person', en: 'Person', fr: 'Personne' },
  started: { de: 'Begonnen', en: 'Started', fr: 'Commencée' },
  lastUsed: { de: 'Zuletzt verwendet', en: 'Last used', fr: 'Dernière utilisation' },
  endsAt: { de: 'Endet spätestens', en: 'Ends at the latest', fr: 'Se termine au plus tard' },
  country: { de: 'Land', en: 'Country', fr: 'Pays' },
  action: { de: 'Aktion', en: 'Action', fr: 'Action' },
};

export const thisSessionText: StaticTranslationString = {
  de: 'Dieser Login',
  en: 'This login',
  fr: 'Cette connexion',
};

export const endAdminSessionText: StaticTranslationString = {
  de: 'Beenden',
  en: 'End',
  fr: 'Terminer',
};

export const couldNotEndAdminSessionText: StaticTranslationString = {
  de: 'Der Admin-Login konnte nicht beendet werden. Versuche es nochmals.',
  en: 'The admin login could not be ended. Please try again.',
  fr: 'La connexion admin n’a pas pu être terminée. Réessaie.',
};

export const showAdminSessionsText: StaticTranslationString = {
  de: 'Alle Admin-Logins',
  en: 'All admin logins',
  fr: 'Toutes les connexions admin',
};

/** To somebody signed in with an account that has no role of the admin panel. */
export const noAdminAccessTitle: StaticTranslationString = {
  de: 'Kein Zugriff auf das Adminpanel',
  en: 'No access to the admin panel',
  fr: 'Pas d’accès au panneau d’administration',
};

export const noAdminAccessText = (name: string): StaticTranslationString => ({
  de: `Du bist als «${name}» angemeldet. Dieser Account hat keinen Zugriff auf das Adminpanel.`,
  en: `You are logged in as “${name}”. This account has no access to the admin panel.`,
  fr: `Tu es connecté·e en tant que «\u00A0${name}\u00A0». Ce compte n’a pas accès au panneau d’administration.`,
});

export const logInWithOtherAccountText: StaticTranslationString = {
  de: 'Mit anderem Account anmelden',
  en: 'Log in with another account',
  fr: 'Se connecter avec un autre compte',
};
