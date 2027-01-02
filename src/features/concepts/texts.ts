import type { Locale, StaticTranslationString } from '@/types/types';
import { formatErrorText } from '@/utils/user-error-message';

/**
 * What the page around a concept says. The page itself shows it in `CONCEPT_LOCALE`; the admin
 * panel and the screen for somebody without access show it in the reader's language.
 */
export const conceptTexts = {
  version: { de: 'Version vom {date}', en: 'Version of {date}', fr: 'Version du {date}' },
  variants: {
    de: 'Varianten dieses Konzepts',
    en: 'Variants of this concept',
    fr: 'Variantes de ce concept',
  },
  notPublished: {
    de: 'Noch nicht veröffentlicht',
    en: 'Not published yet',
    fr: 'Pas encore publié',
  },
  preview: {
    de: 'Entwurfsvorschau. Antworten geht erst, wenn die Seite veröffentlicht ist.',
    en: 'Draft preview. You can only answer once the page is published.',
    fr: 'Aperçu du brouillon. On peut répondre une fois la page publiée.',
  },
  ownAnswersOnly: {
    de: 'Hier siehst du nur deine eigenen Antworten.',
    en: 'You only see your own answers here.',
    fr: 'Tu ne vois ici que tes propres réponses.',
  },
  introTitle: { de: 'So macht ihr mit', en: 'How to take part', fr: 'Comment participer' },
  introPassages: {
    de: 'Text kommentieren',
    en: 'Comment on the text',
    fr: 'Commenter le texte',
  },
  introPassagesHint: {
    de: 'Markiert eine Stelle im Text und tippt auf «Kommentieren».',
    en: 'Select some text and tap “Comment”.',
    fr: 'Sélectionnez un passage et touchez « Commenter ».',
  },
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
  introTasks: { de: 'Aufgaben abhaken', en: 'Tick off tasks', fr: 'Cocher les tâches' },
  introTasksHint: {
    de: 'Ein Häkchen gilt für alle.',
    en: 'A tick counts for everybody.',
    fr: 'Une coche vaut pour tout le monde.',
  },
  introText: { de: 'Text verbessern', en: 'Improve the text', fr: 'Améliorer le texte' },
  introTextHint: {
    de: 'Über «Text bearbeiten» könnt ihr direkt im Text schreiben. Alle sehen Änderungen sofort.',
    en: 'Use “Edit text” to write directly on the page. Everyone sees changes right away.',
    fr: 'Avec « Modifier le texte », vous écrivez directement dans la page. Tout le monde voit les changements aussitôt.',
  },
  introStart: { de: 'Los geht’s', en: 'Let’s go', fr: 'C’est parti' },
  fromReaders: {
    de: 'Kommentare und Antworten',
    en: 'Comments and answers',
    fr: 'Commentaires et réponses',
  },
  editText: { de: 'Text bearbeiten', en: 'Edit text', fr: 'Modifier le texte' },
  editDone: { de: 'Fertig', en: 'Done', fr: 'Terminé' },
  editingHint: {
    de: 'Tippt auf einen Abschnitt, um ihn zu ändern. Alle sehen das sofort.',
    en: 'Tap a section to change it. Everyone sees it right away.',
    fr: 'Touchez un passage pour le modifier. Tout le monde le voit aussitôt.',
  },
  editField: { de: 'Bearbeiten: {text}', en: 'Edit: {text}', fr: 'Modifier : {text}' },
  saved: { de: 'Gespeichert', en: 'Saved', fr: 'Enregistré' },
  saving: { de: 'Wird gespeichert …', en: 'Saving …', fr: 'Enregistrement …' },
  notSaved: { de: 'Nicht gespeichert.', en: 'Not saved.', fr: 'Pas enregistré.' },
  emptyField: {
    de: 'Leere Abschnitte werden mit «Fertig» gelöscht.',
    en: 'Empty sections are deleted when you tap “Done”.',
    fr: 'Les passages vides sont supprimés avec « Terminé ».',
  },
  bold: { de: 'Fett', en: 'Bold', fr: 'Gras' },
  link: { de: 'Link', en: 'Link', fr: 'Lien' },
  source: { de: 'Quelle', en: 'Source', fr: 'Source' },
  /** between the brackets of a new source, to be written over */
  sourceExample: { de: 'Titel, Kapitel', en: 'Title, chapter', fr: 'Titre, chapitre' },
  newTab: {
    de: 'öffnet in neuem Tab',
    en: 'opens in a new tab',
    fr: 's’ouvre dans un nouvel onglet',
  },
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
  backToToday: { de: 'Zurück zu heute', en: 'Back to today', fr: 'Retour à aujourd’hui' },
  pastVersion: {
    de: 'Alter Stand vom {date}',
    en: 'Old state of {date}',
    fr: 'Ancien état du {date}',
  },
  latestVersion: {
    de: 'Heutiger Stand, letzte Änderung {date}',
    en: 'Today’s state, last change {date}',
    fr: 'État actuel, dernière modification {date}',
  },
  timeline: { de: 'Zeitpunkt', en: 'Point in time', fr: 'Moment' },
  earlier: { de: 'Eine Änderung zurück', en: 'One change back', fr: 'Une modification en arrière' },
  later: { de: 'Eine Änderung weiter', en: 'One change on', fr: 'Une modification plus loin' },
  today: { de: 'heute', en: 'today', fr: 'aujourd’hui' },
  historyLoading: {
    de: 'Verlauf wird geladen …',
    en: 'Loading the history …',
    fr: 'Chargement de l’historique …',
  },
  historyNotExact: {
    de: 'Unvollständig vor dem {date}: alte Fassungen von Kommentaren, Titel und Reihenfolge, wieder Geöffnetes und gelöschte Bilder.',
    en: 'Incomplete before {date}: old versions of comments, title and order, what was reopened, and deleted pictures.',
    fr: 'Incomplet avant le {date} : anciennes versions des commentaires, titre et ordre, points rouverts et images supprimées.',
  },
  stopStart: {
    de: 'Erste bekannte Fassung',
    en: 'Oldest known version',
    fr: 'Plus ancienne version connue',
  },
  stopPublished: {
    de: '{name} hat die Seite veröffentlicht',
    en: '{name} published the page',
    fr: '{name} a publié la page',
  },
  stopRestored: {
    de: '{name} hat {topics} auf den Stand vom {date} zurückgesetzt',
    en: '{name} restored {topics} to the state of {date}',
    fr: '{name} a rétabli {topics} dans l’état du {date}',
  },
  stopTextChanged: {
    de: '{name} hat {topics} geändert',
    en: '{name} changed {topics}',
    fr: '{name} a modifié {topics}',
  },
  stopTopicsAdded: {
    de: '{name} hat {topics} hinzugefügt',
    en: '{name} added {topics}',
    fr: '{name} a ajouté {topics}',
  },
  stopTopicsRemoved: {
    de: '{name} hat {topics} entfernt',
    en: '{name} removed {topics}',
    fr: '{name} a retiré {topics}',
  },
  stopOutlineChanged: {
    de: '{name} hat den Seitentitel oder die Reihenfolge der Themen geändert',
    en: '{name} changed the page title or the order of the topics',
    fr: '{name} a modifié le titre de la page ou l’ordre des thèmes',
  },
  stopAnswered: {
    de: '{name} hat {item} beantwortet',
    en: '{name} answered {item}',
    fr: '{name} a répondu : {item}',
  },
  stopCommented: {
    de: '{name} hat Kommentar {n} geschrieben',
    en: '{name} wrote comment {n}',
    fr: '{name} a écrit le commentaire {n}',
  },
  stopReplied: {
    de: '{name} hat auf Kommentar {n} geantwortet',
    en: '{name} replied to comment {n}',
    fr: '{name} a répondu au commentaire {n}',
  },
  stopEntryChanged: {
    de: '{name} hat einen Text bei {item} geändert',
    en: '{name} changed a text at {item}',
    fr: '{name} a modifié un texte ({item})',
  },
  stopEntryDeleted: {
    de: 'Kommentar gelöscht bei {item}',
    en: 'Comment deleted at {item}',
    fr: 'Commentaire supprimé ({item})',
  },
  stopSettled: {
    de: '{name} hat {item} als geklärt markiert',
    en: '{name} marked {item} as settled',
    fr: '{name} a marqué comme réglé : {item}',
  },
  stopReopened: {
    de: '{name} hat {item} wieder geöffnet',
    en: '{name} opened {item} again',
    fr: '{name} a rouvert : {item}',
  },
  stopTaskDone: {
    de: '{name} hat eine Aufgabe erledigt',
    en: '{name} ticked off a task',
    fr: '{name} a coché une tâche',
  },
  stopTaskReopened: {
    de: '{name} hat ein Häkchen entfernt',
    en: '{name} removed a tick',
    fr: '{name} a retiré une coche',
  },
  entryDeleted: { de: 'Kommentar gelöscht', en: 'Comment deleted', fr: 'Commentaire supprimé' },
  thePage: { de: 'die Seite', en: 'the page', fr: 'la page' },
  manyTopics: { de: '{n} Themen', en: '{n} topics', fr: '{n} thèmes' },
  quoted: { de: '«{text}»', en: '“{text}”', fr: '« {text} »' },
  pictureAdded: { de: 'Neues Bild', en: 'New picture', fr: 'Nouvelle image' },
  pictureRemoved: { de: 'Entferntes Bild', en: 'Removed picture', fr: 'Image retirée' },
  restorePage: {
    de: 'Ganze Seite wiederherstellen',
    en: 'Restore the whole page',
    fr: 'Rétablir toute la page',
  },
  restoreTopic: {
    de: 'Dieses Thema wiederherstellen',
    en: 'Restore this topic',
    fr: 'Rétablir ce thème',
  },
  undoChange: {
    de: 'Diese Änderung rückgängig machen',
    en: 'Undo this change',
    fr: 'Annuler cette modification',
  },
  restorePageTitle: {
    de: 'Ganze Seite wiederherstellen?',
    en: 'Restore the whole page?',
    fr: 'Rétablir toute la page ?',
  },
  restorePageHint: {
    de: 'Titel, Texte und Bilder sind danach für alle wieder wie am {date}. Kommentare, Antworten und Häkchen bleiben, wie sie heute sind.',
    en: 'Titles, texts and pictures will be as they were on {date} again, for everybody. Comments, answers and ticks stay as they are today.',
    fr: 'Les titres, les textes et les images seront de nouveau comme le {date}, pour tout le monde. Les commentaires, réponses et coches restent tels qu’ils sont aujourd’hui.',
  },
  restoreTopicTitle: {
    de: '{topic} wiederherstellen?',
    en: 'Restore {topic}?',
    fr: 'Rétablir {topic} ?',
  },
  restoreTopicHint: {
    de: 'Dieses Thema ist danach für alle wieder wie am {date}. Kommentare und Antworten bleiben, wie sie heute sind.',
    en: 'This topic will be as it was on {date} again, for everybody. Comments and answers stay as they are today.',
    fr: 'Ce thème sera de nouveau comme le {date}, pour tout le monde. Les commentaires et réponses restent tels qu’ils sont aujourd’hui.',
  },
  undoTitle: {
    de: 'Änderung an {topic} rückgängig machen?',
    en: 'Undo the change to {topic}?',
    fr: 'Annuler la modification de {topic} ?',
  },
  undoHint: {
    de: 'Nur diese Änderung verschwindet. Was seither geschrieben wurde, bleibt.',
    en: 'Only this change goes away. What was written since stays.',
    fr: 'Seule cette modification disparaît. Ce qui a été écrit depuis reste.',
  },
  restoreIsSafe: {
    de: 'Der heutige Stand bleibt im Verlauf.',
    en: 'Today’s state stays in the history.',
    fr: 'L’état actuel reste dans l’historique.',
  },
  restore: { de: 'Wiederherstellen', en: 'Restore', fr: 'Rétablir' },
  undo: { de: 'Rückgängig machen', en: 'Undo', fr: 'Annuler la modification' },
  historyFailed: {
    de: 'Verlauf konnte nicht geladen werden.',
    en: 'Could not load the history.',
    fr: 'Impossible de charger l’historique.',
  },
  processing: {
    de: 'Antworten werden mit Claude, einer KI, verarbeitet.',
    en: 'Answers are processed with Claude, an AI.',
    fr: 'Les réponses sont traitées avec Claude, une IA.',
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
  formerQuestion: {
    de: 'Frage (nicht mehr auf der Seite)',
    en: 'Question (no longer on the page)',
    fr: 'Question (plus sur la page)',
  },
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
  comment: { de: 'Kommentieren', en: 'Comment', fr: 'Commenter' },
  flowHint: {
    de: 'Zum Kommentieren auf ein Feld oder einen Pfeil tippen.',
    en: 'Tap a box or an arrow to comment on it.',
    fr: 'Touchez une case ou une flèche pour la commenter.',
  },
  toPassage: { de: 'Zur Textstelle', en: 'Show in text', fr: 'Voir dans le texte' },
  passageChanged: {
    de: 'Diese Stelle wurde seither geändert.',
    en: 'This part of the text has changed since.',
    fr: 'Ce passage a été modifié depuis.',
  },
  formerPassages: {
    de: 'Kommentare zu früheren Themen',
    en: 'Comments on earlier topics',
    fr: 'Commentaires sur d’anciens thèmes',
  },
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
    de: 'Tippt für einen Kommentar auf die Stelle im Bild.',
    en: 'Tap a spot on the picture to comment.',
    fr: 'Touchez un endroit de l’image pour commenter.',
  },
  appTeam: {
    de: 'Aufgabe fürs App-Team',
    en: 'Task for the app team',
    fr: 'Tâche pour l’équipe app',
  },
  guest: { de: 'Gast', en: 'Guest', fr: 'Invité' },
  claudeFor: { de: 'Claude für {name}', en: 'Claude for {name}', fr: 'Claude pour {name}' },
  guestTitle: { de: 'Wer bist du?', en: 'Who are you?', fr: 'Qui es-tu ?' },
  guestHint: {
    de: 'Bei deinen Antworten steht dein Name mit «Gast».',
    en: 'Your answers show your name and “Guest”.',
    fr: 'Tes réponses affichent ton nom et « Invité ».',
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
  creatingPdf: { de: 'PDF wird erstellt …', en: 'Creating the PDF …', fr: 'Création du PDF …' },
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
  onPassage: {
    de: 'Kommentar {n} zu «{quote}»',
    en: 'Comment {n} on “{quote}”',
    fr: 'Commentaire {n} sur « {quote} »',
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
    de: 'Bild «{key}» fehlt noch.',
    en: 'Picture “{key}” is still missing.',
    fr: 'L’image « {key} » manque encore.',
  },
  contents: { de: 'Inhalt', en: 'Contents', fr: 'Sommaire' },
  copyLink: { de: 'Link kopieren', en: 'Copy link', fr: 'Copier le lien' },
  copySectionLink: {
    de: 'Link zu «{title}» kopieren',
    en: 'Copy link to “{title}”',
    fr: 'Copier le lien vers « {title} »',
  },
  linkCopied: { de: 'Link kopiert', en: 'Link copied', fr: 'Lien copié' },
  linkNotCopied: {
    de: 'Link nicht kopiert',
    en: 'Could not copy the link',
    fr: 'Lien non copié',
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

/** "Fr, 18. Dezember, 21:14", with the year when it is another one */
export const formatHistoryTime = (iso: string, locale: Locale): string => {
  const yearOf = (time: string | Date): string => inZurich(time, locale, { year: 'numeric' });
  const day = inZurich(iso, locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    ...(yearOf(iso) === yearOf(new Date()) ? {} : { year: 'numeric' }),
  });
  return `${day}, ${inZurich(iso, locale, { hour: '2-digit', minute: '2-digit' })}`;
};

/** "18. Dez.", or "heute" */
export const formatHistoryDay = (iso: string, locale: Locale): string =>
  formatShortDate(iso, locale) === formatShortDate(new Date().toISOString(), locale)
    ? conceptText('today', locale)
    : inZurich(iso, locale, { day: 'numeric', month: 'short' });

/** Who an entry is by, "Claude für …" for a reply through an MCP key. */
export const entryAuthor = (entry: { by: string; isViaClaude: boolean }, locale: Locale): string =>
  entry.isViaClaude ? conceptText('claudeFor', locale, { name: entry.by }) : entry.by;
