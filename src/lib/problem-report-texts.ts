import type { StaticTranslationString } from '@/types/types';

/**
 * The words of reporting a problem at a place, on the map's sheet and on the form. `{topic}` is
 * the forum topic the report goes to, `{place}` the place and `{problem}` what is wrong.
 */
export const problemReportText = {
  title: { de: 'Problem melden', en: 'Report a problem', fr: 'Signaler un problème' },
  whatIsWrong: { de: 'Was ist los?', en: 'What is wrong?', fr: 'Que se passe-t-il ?' },
  whatIsWrongPlaceholder: {
    de: 'z.B. Hahn tropft, Papier ist leer',
    en: 'e.g. The tap drips, no paper left',
    fr: 'p. ex. Le robinet goutte, plus de papier',
  },
  somethingElse: { de: 'Etwas anderes', en: 'Something else', fr: 'Autre chose' },
  alreadyReported: { de: 'schon gemeldet', en: 'already reported', fr: 'déjà signalé' },
  reportedHere: { de: 'Hier schon gemeldet', en: 'Reported here already', fr: 'Déjà signalé ici' },
  meToo: { de: 'Ich auch', en: 'Me too', fr: 'Moi aussi' },
  details: {
    de: 'Was genau, seit wann?',
    en: 'What exactly, since when?',
    fr: 'Quoi exactement, depuis quand ?',
  },
  detailsPlaceholder: {
    de: 'z.B. der zweite von links',
    en: 'e.g. the second from the left',
    fr: 'p. ex. le deuxième depuis la gauche',
  },
  optional: { de: 'freiwillig', en: 'optional', fr: 'facultatif' },
  photos: { de: 'Fotos', en: 'Photos', fr: 'Photos' },
  photoHint: {
    de: 'Am besten zwei: eines von nah, eines mit der Umgebung.',
    en: 'Two work best: one close up, one showing the surroundings.',
    fr: 'Idéalement deux : une de près, une avec les alentours.',
  },
  camera: { de: 'Kamera', en: 'Camera', fr: 'Appareil photo' },
  gallery: { de: 'Galerie', en: 'Gallery', fr: 'Galerie' },
  removePhoto: { de: 'Foto entfernen', en: 'Remove photo', fr: 'Retirer la photo' },
  writeMore: { de: 'Mehr dazu schreiben', en: 'Write more about it', fr: 'En écrire plus' },
  more: { de: 'Mehr dazu', en: 'More about it', fr: 'Plus de détails' },
  placeFromMap: { de: 'Ort von der Karte', en: 'Place on the map', fr: 'Lieu sur la carte' },
  pickedSpot: { de: 'Gewählter Ort', en: 'Chosen spot', fr: 'Lieu choisi' },
  choosePlace: { de: 'Ort wählen', en: 'Choose a place', fr: 'Choisir un lieu' },
  change: { de: 'Ändern', en: 'Change', fr: 'Modifier' },
  send: { de: 'Melden', en: 'Report', fr: 'Signaler' },
  visibility: {
    de: 'Für alle sichtbar, mit deinem Namen. Geht ans Kernteam von «{topic}».',
    en: 'Visible to everyone, with your name. Goes to the core team of “{topic}”.',
    fr: 'Visible par tous, avec ton nom. Va à l’équipe centrale de « {topic} ».',
  },
  visibilityModerated: {
    de: 'Erscheint mit deinem Namen, sobald das Kernteam von «{topic}» es freigegeben hat.',
    en: 'Appears with your name once the core team of “{topic}” has approved it.',
    fr: 'Paraît avec ton nom dès que l’équipe centrale de « {topic} » l’a approuvé.',
  },
  offline: {
    de: 'Zum Melden brauchst du Netz.',
    en: 'You need a connection to report.',
    fr: 'Il te faut du réseau pour signaler.',
  },
  noTopic: {
    de: 'Du bist in keinem Thema des Forums, das Meldungen annimmt.',
    en: 'You are in no topic of the forum that takes reports.',
    fr: 'Tu n’es dans aucun thème du forum qui accepte des signalements.',
  },
  topicName: { de: '«{topic}»', en: '“{topic}”', fr: '« {topic} »' },
  goesTo: { de: 'Geht an', en: 'Goes to', fr: 'Va à' },
  back: { de: 'Zurück', en: 'Back', fr: 'Retour' },
  sent: { de: 'Gemeldet', en: 'Reported', fr: 'Signalé' },
  sentAtPlace: {
    de: '«{problem}» bei {place} ist beim Kernteam von «{topic}». Du bekommst eine Nachricht, wenn sich etwas tut.',
    en: '“{problem}” at {place} is with the core team of “{topic}”. You get a message when something happens.',
    fr: '« {problem} » à {place} est chez l’équipe centrale de « {topic} ». Tu reçois un message dès qu’il y a du nouveau.',
  },
  sentAtPlacePending: {
    de: '«{problem}» bei {place} wartet auf die Freigabe durch das Kernteam von «{topic}». Danach sehen es alle.',
    en: '“{problem}” at {place} is waiting for the core team of “{topic}” to approve it. Then everyone sees it.',
    fr: '« {problem} » à {place} attend l’approbation de l’équipe centrale de « {topic} ». Ensuite, tout le monde le voit.',
  },
  sentPost: {
    de: 'Das Kernteam von «{topic}» weiss Bescheid. Du bekommst eine Nachricht, wenn sich etwas tut.',
    en: 'The core team of “{topic}” knows about it. You get a message when something happens.',
    fr: 'L’équipe centrale de « {topic} » est au courant. Tu reçois un message dès qu’il y a du nouveau.',
  },
  view: { de: 'Ansehen', en: 'View', fr: 'Voir' },
  done: { de: 'Fertig', en: 'Done', fr: 'Terminé' },
} satisfies Record<string, StaticTranslationString>;

/** Puts names into a text; a function as replacement, so a `$` in a name stays a `$`. */
export const fillReportText = (text: string, values: Record<string, string>): string =>
  text.replaceAll(/\{(\w+)\}/g, (placeholder, name: string) => values[name] ?? placeholder);

/** Set on the form when the map hands a picked spot back to the post that is being written. */
export const PICKED_PARAMETER = 'picked';

/** Set on the page of a post right after it was reported, to say that it arrived. */
export const REPORTED_PARAMETER = 'reported';
