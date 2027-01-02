import { APP_SCREEN_NAMES } from '@/lib/app-screen-names';
import type { StaticTranslationString } from '@/types/types';

export const forumMapText = {
  reportHere: {
    de: 'Hier etwas melden',
    en: 'Report something here',
    fr: 'Signaler quelque chose ici',
  },
  /** the title of a spot's sheet, by the map entry it belongs to */
  nearPlace: { de: 'Bei {{place}}', en: 'Near {{place}}', fr: 'Près de {{place}}' },
  /** the chip that shows the forum's reports on the map */
  reports: { de: 'Meldungen', en: 'Reports', fr: 'Signalements' },
  oneReportHere: { de: '1 Meldung hier', en: '1 report here', fr: '1 signalement ici' },
  reportsHere: {
    de: '{{count}} Meldungen hier',
    en: '{{count}} reports here',
    fr: '{{count}} signalements ici',
  },
  oneAffected: { de: '1 Person betroffen', en: '1 person affected', fr: '1 personne concernée' },
  affected: {
    de: '{{count}} Personen betroffen',
    en: '{{count}} people affected',
    fr: '{{count}} personnes concernées',
  },
  privateReport: {
    de: 'Kernteam privat schreiben',
    en: 'Write the core team privately',
    fr: 'Écrire en privé à l’équipe centrale',
  },
  pickTitle: { de: 'Standort wählen', en: 'Choose a location', fr: 'Choisir un emplacement' },
  pickHint: {
    de: 'Tippe auf den Ort, oder verschiebe die Karte, bis der Pin darauf steht.',
    en: 'Tap the spot, or move the map until the pin is on it.',
    fr: 'Touche le lieu, ou déplace la carte jusqu’à ce que l’épingle soit dessus.',
  },
  here: { de: 'Hier', en: 'Here', fr: 'Ici' },
  exactlyHere: { de: 'Genau hier', en: 'Exactly here', fr: 'Exactement ici' },
  withoutEntry: { de: 'Ohne Kartenpunkt', en: 'Without a map entry', fr: 'Sans point de carte' },
  entryDistance: {
    de: 'Kartenpunkt · {m} m vom Pin',
    en: 'Map entry · {m} m from the pin',
    fr: 'Point de carte · {m} m de l’épingle',
  },
  useLocation: {
    de: 'Diesen Standort verwenden',
    en: 'Use this location',
    fr: 'Utiliser cet emplacement',
  },
  cancel: { de: 'Abbrechen', en: 'Cancel', fr: 'Annuler' },
  locate: { de: 'Meinen Standort zeigen', en: 'Show my location', fr: 'Montrer ma position' },
  forum: APP_SCREEN_NAMES.forum,
  reportHint: {
    de: 'Sag dem Kernteam, was hier nicht stimmt.',
    en: 'Tell the core team what is wrong here.',
    fr: 'Dis à l’équipe centrale ce qui ne va pas ici.',
  },
  oneReportOpen: {
    de: '1 Meldung ist hier schon offen',
    en: '1 report is open here already',
    fr: '1 signalement est déjà ouvert ici',
  },
  reportsOpen: {
    de: '{{count}} Meldungen sind hier schon offen',
    en: '{{count}} reports are open here already',
    fr: '{{count}} signalements sont déjà ouverts ici',
  },
  meToo: { de: 'Ich auch', en: 'Me too', fr: 'Moi aussi' },
} satisfies Record<string, StaticTranslationString>;
