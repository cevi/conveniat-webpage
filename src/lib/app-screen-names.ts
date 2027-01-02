import type { StaticTranslationString } from '@/types/types';

/**
 * What each screen of the app is called, by its segment below `/app`. The menu, the title in the
 * header, the default tabs, the pages pinned to the desktop rail, the tiles on Home and the title
 * of the browser tab all read the name here. Home is not in the list: editors name it in the CMS.
 */
export const APP_SCREEN_NAMES = {
  chat: { de: 'Chats', en: 'Chats', fr: 'Chats' },
  forum: { de: 'Forum', en: 'Forum', fr: 'Forum' },
  emergency: { de: 'Notfall', en: 'Emergency', fr: 'Urgence' },
  einsatzzentrale: { de: 'Einsatzzentrale', en: 'Einsatzzentrale', fr: 'Einsatzzentrale' },
  map: { de: 'Karte', en: 'Map', fr: 'Carte' },
  schedule: { de: 'Programm', en: 'Programme', fr: 'Programme' },
  'helper-portal': { de: 'Schichteinsätze', en: 'Helper shifts', fr: 'Services de helpers' },
  'upload-images': { de: 'Bilder hochladen', en: 'Upload pictures', fr: 'Envoyer des photos' },
  'photo-contest': { de: 'Foto-Wettbewerb', en: 'Photo contest', fr: 'Concours photo' },
  story: { de: 'Story', en: 'Story', fr: 'Histoire' },
  challenges: { de: 'Challenges', en: 'Challenges', fr: 'Défis' },
  wristbands: { de: 'Armbänder', en: 'Wristbands', fr: 'Bracelets' },
  material: { de: 'Materialdepot', en: 'Material depot', fr: 'Dépôt de matériel' },
  settings: { de: 'Einstellungen', en: 'Settings', fr: 'Paramètres' },
} satisfies Record<string, StaticTranslationString>;
