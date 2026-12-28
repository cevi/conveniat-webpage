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
  reportIssue: { de: 'Problem melden', en: 'Report an Issue', fr: 'Signaler un problème' },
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
  forum: { de: 'conveniat27 Forum', en: 'conveniat27 Forum', fr: 'Forum conveniat27' },
  newPostHere: {
    de: 'Neuer Beitrag mit diesem Ort',
    en: 'New post with this place',
    fr: 'Nouvelle publication avec ce lieu',
  },
  meToo: { de: 'Ich auch', en: 'Me too', fr: 'Moi aussi' },
} satisfies Record<string, StaticTranslationString>;
