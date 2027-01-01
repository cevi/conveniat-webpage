import type { StaticTranslationString } from '@/types/types';

export const startAdminModeText: StaticTranslationString = {
  de: 'Admin-Sitzung starten',
  en: 'Start admin session',
  fr: 'Démarrer la session admin',
};

export const endAdminModeText: StaticTranslationString = {
  de: 'Admin-Sitzung beenden',
  en: 'End admin session',
  fr: 'Terminer la session admin',
};

/** Under the button on the login page and on the page that asks for admin mode. */
export const adminModeExplanation = (
  hours: number,
  idleMinutes: number,
): StaticTranslationString => ({
  de: `Du meldest dich dafür mit deinem Cevi.DB-Account an. Die Admin-Sitzung endet spätestens nach ${hours} Stunden, oder schon früher, wenn du das Adminpanel ${idleMinutes} Minuten nicht verwendest. In der App bleibst du angemeldet.`,
  en: `You log in with your Cevi.DB account for it. The admin session ends after ${hours} hours at the latest, or earlier when you do not use the admin panel for ${idleMinutes} minutes. You stay logged in to the app.`,
  fr: `Tu te connectes pour cela avec ton compte Cevi.DB. La session admin se termine au plus tard après ${hours} heures, ou plus tôt si tu n’utilises pas le panneau d’administration pendant ${idleMinutes} minutes. Tu restes connecté·e à l’app.`,
});

export const adminModeNeededTitle: StaticTranslationString = {
  de: 'Admin-Sitzung nötig',
  en: 'Admin session needed',
  fr: 'Session admin nécessaire',
};

export const adminModeNeededText: StaticTranslationString = {
  de: 'Das Adminpanel öffnet sich nur mit einer Admin-Sitzung.',
  en: 'The admin panel opens with an admin session only.',
  fr: 'Le panneau d’administration ne s’ouvre qu’avec une session admin.',
};

/** The banner above every page of the admin panel. */
export const adminModeUntilText = (time: string): StaticTranslationString => ({
  de: `Admin-Sitzung bis ${time}`,
  en: `Admin session until ${time}`,
  fr: `Session admin jusqu’à ${time}`,
});

export const couldNotEndAdminModeText: StaticTranslationString = {
  de: 'Die Admin-Sitzung konnte nicht beendet werden. Versuche es nochmals.',
  en: 'The admin session could not be ended. Please try again.',
  fr: 'La session admin n’a pas pu être terminée. Réessaie.',
};

export const openInBrowserText: StaticTranslationString = {
  de: 'Das Adminpanel öffnest du im Browser, nicht in der App.',
  en: 'Open the admin panel in the browser, not in the app.',
  fr: 'Ouvre le panneau d’administration dans le navigateur, pas dans l’app.',
};

export const adminSessionsTitle: StaticTranslationString = {
  de: 'Admin-Sitzungen',
  en: 'Admin sessions',
  fr: 'Sessions admin',
};

export const adminSessionsIntro: StaticTranslationString = {
  de: 'Jede Sitzung hat mit einer eigenen Anmeldung bei der Cevi.DB begonnen. Beende eine, die du nicht kennst oder nicht mehr brauchst: sie verliert ihre Rechte sofort, die Anmeldung in der App bleibt.',
  en: 'Each session began with a Cevi.DB login of its own. End one you do not recognise or no longer need: it loses its rights at once, the login to the app stays.',
  fr: 'Chaque session a commencé par sa propre connexion à Cevi.DB. Termine celle que tu ne reconnais pas ou dont tu n’as plus besoin : elle perd ses droits tout de suite, la connexion à l’app reste.',
};

export const allAdminSessionsIntro: StaticTranslationString = {
  de: 'Als Full Admin siehst du die offenen Sitzungen aller. Beendest du die Sitzung einer anderen Person, steht dein Name im Protokoll.',
  en: 'As a full admin you see everybody’s open sessions. If you end somebody else’s session, the audit log names you.',
  fr: 'En tant que full admin, tu vois les sessions ouvertes de tout le monde. Si tu termines la session d’une autre personne, le journal d’audit indique ton nom.',
};

export const noAdminSessionsText: StaticTranslationString = {
  de: 'Keine offene Sitzung.',
  en: 'No open session.',
  fr: 'Aucune session ouverte.',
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
  de: 'Diese Sitzung',
  en: 'This session',
  fr: 'Cette session',
};

export const endAdminSessionText: StaticTranslationString = {
  de: 'Beenden',
  en: 'End',
  fr: 'Terminer',
};

export const couldNotEndAdminSessionText: StaticTranslationString = {
  de: 'Die Sitzung konnte nicht beendet werden. Versuche es nochmals.',
  en: 'The session could not be ended. Please try again.',
  fr: 'La session n’a pas pu être terminée. Réessaie.',
};

export const showAdminSessionsText: StaticTranslationString = {
  de: 'Sitzungen',
  en: 'Sessions',
  fr: 'Sessions',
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
