import type { Locale, StaticTranslationString } from '@/types/types';
import { formatErrorText } from '@/utils/user-error-message';

/** What the page around a concept says. The concept itself is in German only. */
export const conceptTexts = {
  version: { de: 'Version vom {date}', en: 'Version of {date}', fr: 'Version du {date}' },
  notPublished: {
    de: 'Noch nicht veröffentlicht',
    en: 'Not published yet',
    fr: 'Pas encore publié',
  },
  preview: {
    de: 'Vorschau des Entwurfs. Antworten kann man erst auf der veröffentlichten Seite.',
    en: 'Preview of the draft. Answers are taken on the published page only.',
    fr: 'Aperçu du brouillon. On ne peut répondre que sur la page publiée.',
  },
  introShared: {
    de: 'Alle, die diese Seite sehen, sehen dieselben Häkchen und Antworten. Klickt auf ein Bild, um es gross zu sehen und zu kommentieren.',
    en: 'Everybody who sees this page sees the same ticks and answers. Click a picture to see it large and to comment on it.',
    fr: 'Toutes les personnes qui voient cette page voient les mêmes coches et réponses. Cliquez sur une image pour l’agrandir et la commenter.',
  },
  introOwn: {
    de: 'Du siehst hier nur deine eigenen Antworten. Klick auf ein Bild, um es gross zu sehen und zu kommentieren.',
    en: 'You only see your own answers here. Click a picture to see it large and to comment on it.',
    fr: 'Tu ne vois ici que tes propres réponses. Clique sur une image pour l’agrandir et la commenter.',
  },
  introTitle: { de: 'So macht ihr mit', en: 'How to take part', fr: 'Comment participer' },
  introPictures: {
    de: 'Bilder kommentieren',
    en: 'Comment on pictures',
    fr: 'Commenter les images',
  },
  introPicturesHint: {
    de: 'Öffnet ein Bild und tippt auf die Stelle, die ihr meint.',
    en: 'Open a picture and tap the spot you mean.',
    fr: 'Ouvrez une image et touchez l’endroit dont vous parlez.',
  },
  introQuestions: {
    de: 'Fragen beantworten',
    en: 'Answer questions',
    fr: 'Répondre aux questions',
  },
  introQuestionsHint: {
    de: 'Sie stehen in den blauen Kästen. Mehrere dürfen antworten.',
    en: 'They are in the blue boxes. Several people may answer.',
    fr: 'Elles se trouvent dans les encadrés bleus. Plusieurs personnes peuvent répondre.',
  },
  introTasks: { de: 'Aufgaben abhaken', en: 'Tick off tasks', fr: 'Cocher les tâches' },
  introTasksHint: {
    de: 'Ein Häkchen gilt für alle.',
    en: 'A tick counts for everybody.',
    fr: 'Une coche vaut pour tout le monde.',
  },
  introText: { de: 'Text verbessern', en: 'Improve the text', fr: 'Améliorer le texte' },
  introTextHint: {
    de: 'Zuerst «Text bearbeiten», dann auf den Satz tippen. Alle sehen es sofort.',
    en: 'First “Edit text”, then tap the sentence. Everybody sees it at once.',
    fr: 'D’abord « Modifier le texte », puis touchez la phrase. Tout le monde le voit aussitôt.',
  },
  introStart: { de: 'Los geht’s', en: 'Let’s go', fr: 'C’est parti' },
  legend: {
    de: 'Auf dem weissen Blatt steht das Konzept. Rosa ist, was Lesende dazu geschrieben haben.',
    en: 'The concept is on the white sheet. Pink is what readers wrote about it.',
    fr: 'Le concept figure sur la feuille blanche. En rose, ce que les lectrices et lecteurs ont écrit à son sujet.',
  },
  fromReaders: {
    de: 'Kommentare und Antworten',
    en: 'Comments and answers',
    fr: 'Commentaires et réponses',
  },
  editText: { de: 'Text bearbeiten', en: 'Edit text', fr: 'Modifier le texte' },
  editDone: { de: 'Fertig', en: 'Done', fr: 'Terminé' },
  editingHint: {
    de: 'Ihr bearbeitet das Konzept: tippt auf einen Text. Alle sehen die Änderung sofort.',
    en: 'You are editing the concept: tap a text. Everybody sees the change at once.',
    fr: 'Vous modifiez le concept : touchez un texte. Tout le monde voit le changement aussitôt.',
  },
  editField: { de: 'Bearbeiten: {text}', en: 'Edit: {text}', fr: 'Modifier : {text}' },
  saved: { de: 'Gespeichert', en: 'Saved', fr: 'Enregistré' },
  saving: { de: 'Wird gespeichert …', en: 'Saving …', fr: 'Enregistrement …' },
  notSaved: { de: 'Nicht gespeichert.', en: 'Not saved.', fr: 'Pas enregistré.' },
  emptyField: {
    de: 'Leer. Mit «Fertig» wird der Abschnitt gelöscht.',
    en: 'Empty. “Done” deletes this part.',
    fr: 'Vide. « Terminé » supprime ce passage.',
  },
  bold: { de: 'Fett', en: 'Bold', fr: 'Gras' },
  link: { de: 'Link', en: 'Link', fr: 'Lien' },
  textChanged: {
    de: 'Text geändert von {name}, {date}',
    en: 'Text changed by {name}, {date}',
    fr: 'Texte modifié par {name}, {date}',
  },
  textChangedAt: {
    de: 'Text geändert, {date}',
    en: 'Text changed, {date}',
    fr: 'Texte modifié, {date}',
  },
  isWriting: { de: '{name} schreibt gerade', en: '{name} is writing', fr: '{name} écrit' },
  somebody: { de: 'Jemand', en: 'Somebody', fr: 'Quelqu’un' },
  history: { de: 'Verlauf', en: 'History', fr: 'Historique' },
  historyEmpty: {
    de: 'Noch keine Änderungen.',
    en: 'No changes yet.',
    fr: 'Pas encore de modifications.',
  },
  historyFailed: {
    de: 'Der Verlauf lässt sich gerade nicht laden.',
    en: 'The history cannot be loaded right now.',
    fr: 'L’historique ne peut pas être chargé pour le moment.',
  },
  undoChange: { de: 'Rückgängig machen', en: 'Undo', fr: 'Annuler la modification' },
  processing: {
    de: 'Antworten und Namen werden mit Claude, einer KI, verarbeitet.',
    en: 'Answers and names are processed with Claude, an AI.',
    fr: 'Les réponses et les noms sont traités avec Claude, une IA.',
  },
  tasks: { de: 'Aufgaben für euch', en: 'Tasks for you', fr: 'Tâches pour vous' },
  taskDoneBy: {
    de: 'Erledigt von {name}, {date}',
    en: 'Done by {name}, {date}',
    fr: 'Fait par {name}, {date}',
  },
  taskDone: { de: 'Erledigt, {date}', en: 'Done, {date}', fr: 'Fait, {date}' },
  questions: { de: 'Fragen an euch:', en: 'Questions for you:', fr: 'Questions pour vous :' },
  open: { de: 'offen', en: 'open', fr: 'ouverte' },
  answered: { de: 'beantwortet', en: 'answered', fr: 'répondue' },
  closed: { de: 'geklärt', en: 'settled', fr: 'réglée' },
  question: { de: 'Frage {n}', en: 'Question {n}', fr: 'Question {n}' },
  aboutQuestion: {
    de: 'Antworten zu Frage {n}',
    en: 'Answers to question {n}',
    fr: 'Réponses à la question {n}',
  },
  showQuestion: { de: 'Frage anzeigen', en: 'Show question', fr: 'Afficher la question' },
  answer: { de: 'Antworten', en: 'Answer', fr: 'Répondre' },
  answerMore: { de: 'Weiter antworten', en: 'Add an answer', fr: 'Ajouter une réponse' },
  writeAnswer: { de: 'Antwort schreiben', en: 'Write an answer', fr: 'Écrire une réponse' },
  writeComment: {
    de: 'Kommentar schreiben',
    en: 'Write a comment',
    fr: 'Écrire un commentaire',
  },
  send: { de: 'Senden', en: 'Send', fr: 'Envoyer' },
  next: { de: 'Weiter', en: 'Continue', fr: 'Continuer' },
  save: { de: 'Speichern', en: 'Save', fr: 'Enregistrer' },
  cancel: { de: 'Abbrechen', en: 'Cancel', fr: 'Annuler' },
  discard: { de: 'Verwerfen', en: 'Discard', fr: 'Abandonner' },
  edit: { de: 'Ändern', en: 'Change', fr: 'Modifier' },
  remove: { de: 'Löschen', en: 'Delete', fr: 'Supprimer' },
  removeConfirm: {
    de: 'Endgültig löschen?',
    en: 'Delete for good?',
    fr: 'Supprimer définitivement ?',
  },
  edited: { de: 'geändert', en: 'changed', fr: 'modifié' },
  settle: { de: 'Geklärt', en: 'Settled', fr: 'Réglé' },
  reopen: { de: 'Wieder öffnen', en: 'Open again', fr: 'Rouvrir' },
  toPicture: { de: 'Zum Bild', en: 'Show in picture', fr: 'Voir dans l’image' },
  formerPictures: {
    de: 'Kommentare zu früheren Bildern',
    en: 'Comments on earlier pictures',
    fr: 'Commentaires sur d’anciennes images',
  },
  commentPicture: {
    de: 'Stelle im Bild kommentieren: {caption}. Mit den Pfeiltasten verschieben, mit Enter setzen.',
    en: 'Comment on a spot in the picture: {caption}. Move with the arrow keys, place with Enter.',
    fr: 'Commenter un endroit de l’image : {caption}. Déplacer avec les flèches, placer avec Entrée.',
  },
  pauseGif: { de: 'Animation anhalten', en: 'Pause animation', fr: 'Arrêter l’animation' },
  playGif: { de: 'Animation abspielen', en: 'Play animation', fr: 'Lancer l’animation' },
  oneAnswer: { de: '1 Antwort', en: '1 answer', fr: '1 réponse' },
  manyAnswers: { de: '{n} Antworten', en: '{n} answers', fr: '{n} réponses' },
  oneMoreNote: { de: '1 weiterer Kommentar', en: '1 more comment', fr: '1 autre commentaire' },
  manyMoreNotes: {
    de: '{n} weitere Kommentare',
    en: '{n} more comments',
    fr: '{n} autres commentaires',
  },
  lessNotes: { de: 'Weniger anzeigen', en: 'Show less', fr: 'Afficher moins' },
  draft: { de: 'Entwurf', en: 'Draft', fr: 'Brouillon' },
  close: { de: 'Schliessen', en: 'Close', fr: 'Fermer' },
  picture: { de: 'Bild', en: 'Picture', fr: 'Image' },
  openPicture: {
    de: 'Bild gross anzeigen: {caption}',
    en: 'Show picture large: {caption}',
    fr: 'Agrandir l’image : {caption}',
  },
  commentHint: {
    de: 'Klickt auf eine Stelle im Bild, um sie zu kommentieren.',
    en: 'Click a spot in the picture to comment on it.',
    fr: 'Cliquez sur un endroit de l’image pour le commenter.',
  },
  appTeam: {
    de: 'Aufgabe für uns, das App-Team',
    en: 'A task for us, the app team',
    fr: 'Une tâche pour nous, l’équipe app',
  },
  guest: { de: 'Gast', en: 'Guest', fr: 'Invité' },
  claudeFor: { de: 'Claude für {name}', en: 'Claude for {name}', fr: 'Claude pour {name}' },
  guestTitle: { de: 'Wer bist du?', en: 'Who are you?', fr: 'Qui es-tu ?' },
  guestHint: {
    de: 'Dein Name steht mit dem Zusatz «Gast» bei deinen Antworten.',
    en: 'Your name is shown with your answers, marked as “Guest”.',
    fr: 'Ton nom figure avec tes réponses, avec la mention « Invité ».',
  },
  firstName: { de: 'Vorname', en: 'First name', fr: 'Prénom' },
  lastName: { de: 'Nachname', en: 'Last name', fr: 'Nom' },
  ceviName: {
    de: 'Ceviname (freiwillig)',
    en: 'Cevi name (optional)',
    fr: 'Nom Cevi (facultatif)',
  },
  writingAs: {
    de: 'Du schreibst als {name}.',
    en: 'You write as {name}.',
    fr: 'Tu écris en tant que {name}.',
  },
  changeName: { de: 'Name ändern', en: 'Change name', fr: 'Changer de nom' },
  reload: { de: 'Neu laden', en: 'Reload', fr: 'Recharger' },
  offline: {
    de: 'Keine Verbindung. Neue Antworten erscheinen, sobald du wieder online bist.',
    en: 'No connection. New answers appear once you are back online.',
    fr: 'Pas de connexion. Les nouvelles réponses apparaîtront dès que tu seras en ligne.',
  },
  exportPdf: { de: 'Als PDF exportieren', en: 'Export as PDF', fr: 'Exporter en PDF' },
  exportAnswers: {
    de: 'Antworten und Kommentare mitnehmen',
    en: 'Include answers and comments',
    fr: 'Inclure les réponses et commentaires',
  },
  exportHint: {
    de: 'Mit den Namen aller, die geantwortet haben.',
    en: 'With the names of everybody who answered.',
    fr: 'Avec les noms de toutes les personnes qui ont répondu.',
  },
  exportHintOwn: {
    de: 'Mit deinen eigenen Antworten.',
    en: 'With your own answers.',
    fr: 'Avec tes propres réponses.',
  },
  downloadPdf: { de: 'PDF herunterladen', en: 'Download PDF', fr: 'Télécharger le PDF' },
  exportFailed: {
    de: 'Das PDF konnte nicht erstellt werden. Versuche es nochmals.',
    en: 'The PDF could not be created. Try again.',
    fr: 'Le PDF n’a pas pu être créé. Réessaie.',
  },
  pdfCurrent: { de: 'Aktuelle Version', en: 'Current version', fr: 'Version actuelle' },
  pdfExported: { de: 'Exportiert am {date}', en: 'Exported on {date}', fr: 'Exporté le {date}' },
  pdfPage: { de: 'Seite {n} von {total}', en: 'Page {n} of {total}', fr: 'Page {n} sur {total}' },
  onPicture: {
    de: 'Kommentar {n} zum Bild «{caption}»',
    en: 'Comment {n} on the picture “{caption}”',
    fr: 'Commentaire {n} sur l’image « {caption} »',
  },
  unavailableTitle: {
    de: 'Diese Seite ist nicht verfügbar',
    en: 'This page is not available',
    fr: 'Cette page n’est pas disponible',
  },
  unavailable: {
    de: 'Entweder gibt es sie nicht, oder du hast keinen Zugriff. Melde dich beim App-Team, wenn du sie sehen solltest.',
    en: 'Either it does not exist or you have no access. Ask the app team if you should see it.',
    fr: 'Elle n’existe pas ou tu n’y as pas accès. Adresse-toi à l’équipe app si tu devrais la voir.',
  },
  linkInvalid: {
    de: 'Dieser Gast-Link ist abgelaufen oder wurde widerrufen. Bitte die Person, die ihn dir geschickt hat, um einen neuen.',
    en: 'This guest link has expired or was revoked. Ask whoever sent it to you for a new one.',
    fr: 'Ce lien invité a expiré ou a été révoqué. Demande un nouveau lien à la personne qui te l’a envoyé.',
  },
  toLogin: {
    de: 'Mit Cevi.DB anmelden',
    en: 'Log in with Cevi.DB',
    fr: 'Se connecter avec Cevi.DB',
  },
  pin: { de: 'Kommentar {n}', en: 'Comment {n}', fr: 'Commentaire {n}' },
  newPin: { de: 'Neuer Kommentar', en: 'New comment', fr: 'Nouveau commentaire' },
  unsentTitle: { de: 'Nicht gesendeter Text', en: 'Unsent text', fr: 'Texte non envoyé' },
  unsentHint: {
    de: 'Was du kommentieren wolltest, gibt es auf der Seite nicht mehr. Kopiere den Text, wenn du ihn noch brauchst.',
    en: 'What you were writing on is no longer on the page. Copy the text if you still need it.',
    fr: 'Ce que tu voulais commenter n’est plus sur la page. Copie le texte si tu en as encore besoin.',
  },
  missingPicture: {
    de: 'Dieses Bild fehlt noch: {key}',
    en: 'This picture is still missing: {key}',
    fr: 'Cette image manque encore : {key}',
  },
  linkOpening: {
    de: 'Seite wird geöffnet …',
    en: 'Opening the page …',
    fr: 'Ouverture de la page …',
  },
} as const satisfies Record<string, StaticTranslationString>;

export type ConceptTextKey = keyof typeof conceptTexts;

/** A text of the page in the reader's language, with its placeholders filled in. */
export const conceptText = (
  key: ConceptTextKey,
  locale: Locale,
  params: Record<string, string | number> = {},
): string => formatErrorText(conceptTexts[key][locale], params);

const inZurich = (
  iso: string | Date,
  locale: Locale,
  options: Intl.DateTimeFormatOptions,
): string =>
  new Date(iso).toLocaleString(`${locale}-CH`, { timeZone: 'Europe/Zurich', ...options });

/** "28. Dezember 2026" */
export const formatConceptDate = (iso: string | Date, locale: Locale): string =>
  inZurich(iso, locale, { day: 'numeric', month: 'long', year: 'numeric' });

/** "28.12.2026" */
export const formatShortDate = (iso: string, locale: Locale): string =>
  inZurich(iso, locale, { day: '2-digit', month: '2-digit', year: 'numeric' });

/** "28.12., 16:05", as it stands next to an answer */
export const formatConceptTime = (iso: string, locale: Locale): string =>
  inZurich(iso, locale, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** "28. Dezember 2026, 16:20" */
export const formatConceptDateTime = (iso: string | Date, locale: Locale): string =>
  `${formatConceptDate(iso, locale)}, ${inZurich(iso, locale, { hour: '2-digit', minute: '2-digit' })}`;

/** Who an entry is by, "Claude für …" for a reply through an MCP key. */
export const entryAuthor = (entry: { by: string; isViaClaude: boolean }, locale: Locale): string =>
  entry.isViaClaude ? conceptText('claudeFor', locale, { name: entry.by }) : entry.by;
