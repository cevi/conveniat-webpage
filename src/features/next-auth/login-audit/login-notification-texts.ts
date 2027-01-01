import type { Locale, StaticTranslationString } from '@/types/types';

/** What a notification about a login says of it. */
export interface LoginFacts {
  /** the host name of the deployment, like `conveniat27.ch` */
  site: string;
  /** `Zürich, Schweiz`, or the words for an unknown place */
  place: string;
  /** `Firefox auf Windows` */
  device: string;
  /** `30.12. um 21:14`, in camp time */
  time: string;
  /** the IP address, when it is known */
  address?: string;
}

const ZURICH = 'Europe/Zurich';

export const unknownPlaceText: StaticTranslationString = {
  de: 'Ort unbekannt',
  en: 'Unknown place',
  fr: 'Lieu inconnu',
};

/** The name of a country in a language, like `Schweiz` for `CH`; the code if it has none. */
export const countryName = (code: string, locale: Locale): string => {
  try {
    return new Intl.DisplayNames([locale], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
};

const deviceJoin: StaticTranslationString = { de: 'auf', en: 'on', fr: 'sous' };
const timeJoin: StaticTranslationString = { de: 'um', en: 'at', fr: 'à' };

const otherFamily: StaticTranslationString = { de: 'unbekannt', en: 'unknown', fr: 'inconnu' };

/** The device in words, like `Firefox auf Windows`; `other` is what the parser did not know. */
export const deviceWords = (browser: string, os: string, locale: Locale): string => {
  const name = (family: string): string => (family === 'other' ? otherFamily[locale] : family);
  return `${name(browser)} ${deviceJoin[locale]} ${name(os)}`;
};

/** The day and the time of a login in camp time, like `30.12. um 21:14`. */
export const timeWords = (date: Date, locale: Locale): string => {
  const day = new Intl.DateTimeFormat('de-CH', {
    day: '2-digit',
    month: '2-digit',
    timeZone: ZURICH,
  }).format(date);
  const time = new Intl.DateTimeFormat('de-CH', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: ZURICH,
  }).format(date);
  return `${day} ${timeJoin[locale]} ${time}`;
};

type Text = (facts: LoginFacts) => string;

/** To the person who logged in, from a device or a place not seen before. */
export const newLoginTexts: Record<Locale, { title: Text; body: Text; mail: Text }> = {
  de: {
    title: ({ site }) => `Neue Anmeldung bei ${site}`,
    body: ({ place, device, time }) =>
      `${time} · ${place} · ${device}. Warst du das nicht? Tippe hier.`,
    mail: ({ site, place, device, time, address }) =>
      [
        `Jemand hat sich mit deinem Konto bei ${site} angemeldet:`,
        '',
        `Zeit: ${time}`,
        `Ort: ${place}`,
        ...(address === undefined ? [] : [`IP-Adresse: ${address}`]),
        `Gerät: ${device}`,
        '',
        'Warst du das, ist alles in Ordnung und du musst nichts tun.',
        '',
        'Warst du das nicht? Öffne diesen Link und bestätige es dort. Dann beenden wir diese Anmeldung und informieren die Full Admins:',
      ].join('\n'),
  },
  fr: {
    title: ({ site }) => `Nouvelle connexion sur ${site}`,
    body: ({ place, device, time }) =>
      `${time} · ${place} · ${device}. Ce n’était pas toi ? Touche ici.`,
    mail: ({ site, place, device, time, address }) =>
      [
        `Quelqu’un s’est connecté à ton compte sur ${site} :`,
        '',
        `Heure : ${time}`,
        `Lieu : ${place}`,
        ...(address === undefined ? [] : [`Adresse IP : ${address}`]),
        `Appareil : ${device}`,
        '',
        'Si c’était toi, tout va bien et tu n’as rien à faire.',
        '',
        'Ce n’était pas toi ? Ouvre ce lien et confirme-le. Nous terminerons alors cette connexion et informerons les admins complets :',
      ].join('\n'),
  },
  en: {
    title: ({ site }) => `New login to ${site}`,
    body: ({ place, device, time }) => `${time} · ${place} · ${device}. Wasn't you? Tap here.`,
    mail: ({ site, place, device, time, address }) =>
      [
        `Somebody logged in to your account on ${site}:`,
        '',
        `Time: ${time}`,
        `Place: ${place}`,
        ...(address === undefined ? [] : [`IP address: ${address}`]),
        `Device: ${device}`,
        '',
        'If that was you, everything is fine and there is nothing to do.',
        '',
        "Wasn't you? Open this link and confirm it there. We then end this login and let the full admins know:",
      ].join('\n'),
  },
};

/** Why the full admins hear of a login. */
export type AdminAlertReason = 'night' | 'abroad' | 'reported' | 'country-changed';

const reasonWords: Record<AdminAlertReason, StaticTranslationString> = {
  night: { de: 'in der Nacht', en: 'at night', fr: 'pendant la nuit' },
  abroad: { de: 'aus dem Ausland', en: 'from abroad', fr: 'depuis l’étranger' },
  reported: {
    de: 'als fremd gemeldet',
    en: 'reported as not theirs',
    fr: 'signalée comme étrangère',
  },
  'country-changed': {
    de: 'mit einem Admin-Login aus einem anderen Land verwendet',
    en: 'used with an admin login from another country',
    fr: 'utilisée avec une connexion admin depuis un autre pays',
  },
};

/** To the full admins, about a login of somebody watched. */
export const adminAlertTexts: Record<
  Locale,
  {
    title: (reasons: AdminAlertReason[]) => string;
    body: (name: string, facts: LoginFacts) => string;
  }
> = {
  de: {
    title: (reasons) =>
      `Anmeldung ${reasons.map((reason) => reasonWords[reason].de).join(' und ')}`,
    body: (name, { site, place, device, time }) =>
      `${name} bei ${site}: ${time} · ${place} · ${device}. Details im Protokoll im Adminpanel.`,
  },
  fr: {
    title: (reasons) => `Connexion ${reasons.map((reason) => reasonWords[reason].fr).join(' et ')}`,
    body: (name, { site, place, device, time }) =>
      `${name} sur ${site} : ${time} · ${place} · ${device}. Détails dans le journal du panneau d’administration.`,
  },
  en: {
    title: (reasons) => `Login ${reasons.map((reason) => reasonWords[reason].en).join(' and ')}`,
    body: (name, { site, place, device, time }) =>
      `${name} on ${site}: ${time} · ${place} · ${device}. Details in the audit log of the admin panel.`,
  },
};

/** The line under a mail to the full admins. */
export const adminAlertFooter: StaticTranslationString = {
  de: 'Diese Nachricht geht an alle Full Admins.',
  en: 'This message goes to all full admins.',
  fr: 'Ce message est envoyé à tous les admins complets.',
};
