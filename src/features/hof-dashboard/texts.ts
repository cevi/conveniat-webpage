import type { Locale, StaticTranslationString } from '@/types/types';

/** Every string of the Hof dashboard that an editor does not own. */
export const text = {
  loginRequired: {
    de: 'Melde dich mit deinem Cevi.DB-Konto an, um das Dashboard deines Hofs zu öffnen.',
    en: 'Sign in with your Cevi.DB account to open the dashboard of your Hof.',
    fr: 'Connecte-toi avec ton compte Cevi.DB pour ouvrir le tableau de bord de ton Hof.',
  },
  login: {
    de: 'Mit Cevi.DB anmelden',
    en: 'Sign in with Cevi.DB',
    fr: 'Se connecter avec Cevi.DB',
  },
  noAccess: {
    de: 'Du hast keinen Zugriff auf ein Hof-Dashboard. Es öffnet sich für die AVP eines Hofs, in der Cevi.DB Adressverwalter/in seiner Gruppe. Hast du mehrere Cevi.DB-Konten, melde dich ab und mit dem richtigen wieder an.',
    en: "You have no access to a Hof dashboard. It opens for a Hof's AVP, an address manager of its group in Cevi.DB. If you have several Cevi.DB accounts, sign out and back in with the right one.",
    fr: "Tu n'as accès à aucun tableau de bord de Hof. Il s'ouvre pour l'AVP d'un Hof, qui gère les adresses de son groupe dans la Cevi.DB. Si tu as plusieurs comptes Cevi.DB, déconnecte-toi et reconnecte-toi avec le bon.",
  },
  loadError: {
    de: 'Das Dashboard konnte nicht geladen werden.',
    en: 'The dashboard could not be loaded.',
    fr: "Le tableau de bord n'a pas pu être chargé.",
  },
  loading: { de: 'Wird geladen …', en: 'Loading …', fr: 'Chargement …' },
  retry: { de: 'Erneut versuchen', en: 'Try again', fr: 'Réessayer' },
  hof: { de: 'Hof', en: 'Hof', fr: 'Hof' },
  tabs: { de: 'Bereiche', en: 'Sections', fr: 'Rubriques' },
  breadcrumbs: { de: 'Pfad', en: 'Breadcrumbs', fr: 'Fil d’Ariane' },
  reviewerView: { de: 'Ressort-Ansicht', en: 'Ressort view', fr: 'Vue du Ressort' },
  avpView: { de: 'AVP-Ansicht', en: 'AVP view', fr: 'Vue AVP' },
  role: { de: 'Rolle', en: 'Role', fr: 'Rôle' },
  responsibleShort: { de: 'AVP', en: 'AVP', fr: 'AVP' },
  tabDocuments: { de: 'Dokumente', en: 'Documents', fr: 'Documents' },
  responsibleMissing: {
    de: 'In der Cevi.DB ist für diesen Hof noch keine Adressverwaltung eingetragen.',
    en: 'Cevi.DB has no address manager for this Hof yet.',
    fr: "Cevi.DB n'indique encore aucune gestion des adresses pour ce Hof.",
  },
  progress: { de: 'Stand der Abgaben', en: 'Progress', fr: 'Avancement' },
  progressCount: {
    de: '{done} von {total} abgegeben',
    en: '{done} of {total} handed in',
    fr: '{done} sur {total} déposés',
  },
  allDone: {
    de: 'Alles abgegeben. Danke!',
    en: 'Everything is handed in. Thank you!',
    fr: 'Tout est déposé. Merci !',
  },
  deadlines: { de: 'Termine', en: 'Deadlines', fr: 'Échéances' },
  inDays: { de: 'in {n} Tagen', en: 'in {n} days', fr: 'dans {n} jours' },
  inOneDay: { de: 'morgen', en: 'tomorrow', fr: 'demain' },
  today: { de: 'heute', en: 'today', fr: "aujourd'hui" },
  oneDayAgo: { de: 'seit 1 Tag überfällig', en: '1 day overdue', fr: 'en retard d’un jour' },
  deadlinePassed: { de: 'Frist abgelaufen', en: 'Deadline passed', fr: 'Délai dépassé' },
  daysAgo: {
    de: 'seit {n} Tagen überfällig',
    en: '{n} days overdue',
    fr: 'en retard de {n} jours',
  },
  dueOn: { de: 'Frist {date}', en: 'Due {date}', fr: 'Échéance {date}' },
  noOfficialDocuments: {
    de: 'Es sind noch keine Unterlagen verfügbar.',
    en: 'No documents available yet.',
    fr: 'Aucun document disponible pour le moment.',
  },
  submittedDocuments: {
    de: 'Abgegebene Dateien',
    en: 'Files handed in',
    fr: 'Fichiers déposés',
  },
  download: { de: 'Herunterladen', en: 'Download', fr: 'Télécharger' },
  offline: {
    de: 'Keine Verbindung. Versuche es erneut, sobald du wieder Empfang hast.',
    en: 'No connection. Try again once you have signal.',
    fr: 'Pas de connexion. Réessaie dès que tu as du réseau.',
  },
  earlierVersions: {
    de: 'Frühere Versionen ({n})',
    en: 'Earlier versions ({n})',
    fr: 'Versions précédentes ({n})',
  },
  version: { de: 'Version {n}', en: 'Version {n}', fr: 'Version {n}' },
  gapClosed: {
    de: 'Abgabe geschlossen',
    en: 'Closed',
    fr: 'Dépôt fermé',
  },
  gapMissing: { de: 'Noch nicht abgegeben', en: 'Not handed in yet', fr: 'Pas encore déposé' },
  handIn: { de: 'Abgeben', en: 'Hand in', fr: 'Déposer' },
  handInNewVersion: {
    de: 'Neue Version abgeben',
    en: 'Hand in a new version',
    fr: 'Déposer une nouvelle version',
  },
  handInAnother: {
    de: 'Weiteren Eintrag abgeben',
    en: 'Hand in another entry',
    fr: 'Déposer une autre entrée',
  },
  placeOrder: { de: 'Bestellen', en: 'Place order', fr: 'Commander' },
  changeOrder: { de: 'Bestellung anpassen', en: 'Change order', fr: 'Modifier la commande' },
  cancel: { de: 'Abbrechen', en: 'Cancel', fr: 'Annuler' },
  handedIn: { de: 'Eingereicht', en: 'Submitted', fr: 'Déposé' },
  formClosed: {
    de: 'Die Abgabe ist seit dem {date} geschlossen. Änderungen nimmt das Ressort entgegen.',
    en: 'Handing in closed on {date}. Contact the Ressort for changes.',
    fr: 'Le dépôt est fermé depuis le {date}. Adresse-toi au Ressort pour toute modification.',
  },
  entryUntitled: { de: 'Eintrag', en: 'Entry', fr: 'Entrée' },
  withdraw: { de: 'Zurückziehen', en: 'Withdraw', fr: 'Retirer' },
  withdrawQuestion: {
    de: 'Diese Abgabe mit ihren Dateien löschen?',
    en: 'Delete this submission with its files?',
    fr: 'Supprimer ce dépôt avec ses fichiers ?',
  },
  withdrawConfirm: { de: 'Löschen', en: 'Delete', fr: 'Supprimer' },
  withdrawDone: {
    de: 'Abgabe zurückgezogen',
    en: 'Submission withdrawn',
    fr: 'Dépôt retiré',
  },
  withdrawFailed: {
    de: 'Die Abgabe konnte nicht zurückgezogen werden.',
    en: 'The submission could not be withdrawn.',
    fr: "Le dépôt n'a pas pu être retiré.",
  },
  withdrawLocked: {
    de: 'Das Ressort hat die Abgabe schon aufgenommen. Melde dich dort für Änderungen.',
    en: 'The Ressort has already taken this up. Contact them for changes.',
    fr: 'Le Ressort a déjà pris ce dépôt en charge. Adresse-toi à lui pour toute modification.',
  },
  discardUnsaved: {
    de: 'Ein offenes Formular geht verloren. Trotzdem den Hof wechseln?',
    en: 'An open form will be lost. Switch the Hof anyway?',
    fr: 'Un formulaire ouvert sera perdu. Changer de Hof quand même ?',
  },
  signedInAs: {
    de: 'Angemeldet als {name}',
    en: 'Signed in as {name}',
    fr: 'Connecté·e en tant que {name}',
  },
  reviewTitle: {
    de: 'Antwort des Ressorts',
    en: 'The Ressort’s answer',
    fr: 'Réponse du Ressort',
  },
  commentStep: { de: 'Kommentar', en: 'Comment', fr: 'Commentaire' },
  commentRemoved: { de: 'Rückmeldung entfernt', en: 'Feedback removed', fr: 'Retour supprimé' },
  markedFinal: {
    de: 'Als definitiv markiert',
    en: 'Marked as final',
    fr: 'Marqué comme définitif',
  },
  finalLifted: {
    de: 'Definitiv aufgehoben',
    en: 'No longer final',
    fr: 'Plus définitif',
  },
  commentLabel: {
    de: 'Kommentar an den Hof',
    en: 'Comment to the Hof',
    fr: 'Commentaire au Hof',
  },
  sendComment: { de: 'Kommentar senden', en: 'Send comment', fr: 'Envoyer le commentaire' },
  commentFailed: {
    de: 'Der Kommentar konnte nicht gesendet werden.',
    en: 'The comment could not be sent.',
    fr: "Le commentaire n'a pas pu être envoyé.",
  },
  reviewerUnknown: { de: 'Unbekannt', en: 'Unknown', fr: 'Inconnu' },
  finalLabel: {
    de: 'Definitiv: keine weiteren Versionen',
    en: 'Final: no further versions',
    fr: 'Définitif : plus de nouvelles versions',
  },
  finalShort: { de: 'definitiv', en: 'final', fr: 'définitif' },
  finalized: {
    de: 'Das Ressort hat diese Version als definitiv markiert. Änderungen laufen über das Ressort.',
    en: 'The Ressort marked this version as final. Changes go through the Ressort.',
    fr: 'Le Ressort a marqué cette version comme définitive. Les modifications passent par lui.',
  },
  reviewStatus: { de: 'Status', en: 'Status', fr: 'Statut' },
  autosaveOffline: {
    de: 'Offline – wird gespeichert, sobald du wieder Empfang hast',
    en: 'Offline – saves once you have signal',
    fr: 'Hors ligne – enregistré dès que tu as du réseau',
  },
  autosaveError: {
    de: 'Nicht gespeichert',
    en: 'Not saved',
    fr: 'Non enregistré',
  },
  saving: { de: 'Wird gespeichert …', en: 'Saving …', fr: 'Enregistrement …' },
  saved: { de: 'Gespeichert', en: 'Saved', fr: 'Enregistré' },
  signOut: { de: 'Abmelden', en: 'Sign out', fr: 'Se déconnecter' },
  allHoefe: { de: 'Alle Höfe', en: 'All Höfe', fr: 'Tous les Höfe' },
  hoefeCount: { de: '{n} Höfe', en: '{n} Höfe', fr: '{n} Höfe' },
  testHof: { de: 'Test', en: 'Test', fr: 'Test' },
  withoutForm: { de: 'ohne {form}', en: 'without {form}', fr: 'sans {form}' },
  allHandedIn: {
    de: 'Alle Höfe haben {form} abgegeben',
    en: 'Every Hof handed in {form}',
    fr: 'Tous les Höfe ont déposé {form}',
  },
  writeToHoefe: {
    de: 'Diese Höfe anschreiben',
    en: 'Write to these Höfe',
    fr: 'Écrire à ces Höfe',
  },
  copyAddresses: {
    de: 'Adressen kopieren',
    en: 'Copy addresses',
    fr: 'Copier les adresses',
  },
  addressesCopied: {
    de: '{n} Adressen kopiert',
    en: '{n} addresses copied',
    fr: '{n} adresses copiées',
  },
  copyFailed: {
    de: 'Die Adressen konnten nicht kopiert werden.',
    en: 'The addresses could not be copied.',
    fr: "Les adresses n'ont pas pu être copiées.",
  },
  viewList: { de: 'Liste', en: 'List', fr: 'Liste' },
  viewTimeline: { de: 'Fahrplan', en: 'Timeline', fr: 'Calendrier' },
  allForms: { de: 'Alle Abgaben', en: 'All submissions', fr: 'Tous les dépôts' },
  fillIn: { de: 'Ausfüllen', en: 'Fill in', fr: 'Remplir' },
  todayShort: { de: 'Heute', en: 'Today', fr: "Aujourd'hui" },
  otherDocuments: { de: 'Weitere', en: 'Others', fr: 'Autres' },
  dayOne: { de: '1 Tag', en: '1 day', fr: '1 jour' },
  dayMany: { de: '{n} Tage', en: '{n} days', fr: '{n} jours' },
  accept: { de: 'Freigeben', en: 'Accept', fr: 'Valider' },
  sendBack: { de: 'Überarbeiten lassen', en: 'Send back', fr: 'Faire réviser' },
  reviewAccepted: {
    de: '{name} freigegeben',
    en: '{name} accepted',
    fr: '{name} : validé',
  },
  acceptOrder: {
    de: 'Definitiv bestätigen',
    en: 'Confirm as final',
    fr: 'Confirmer définitivement',
  },
  reviewSentBack: {
    de: '{name} zur Überarbeitung zurückgegeben',
    en: '{name} sent back for revision',
    fr: '{name} : renvoyé pour révision',
  },
  commentNeeded: {
    de: 'Schreib dem Hof, was er ändern soll.',
    en: 'Tell the Hof what to change.',
    fr: 'Écris au Hof ce qu’il doit modifier.',
  },
  closedSince: {
    de: 'geschlossen seit {date}',
    en: 'closed since {date}',
    fr: 'fermé depuis le {date}',
  },
  closeReview: {
    de: 'Schliessen',
    en: 'Close',
    fr: 'Fermer',
  },
  dueToday: {
    de: 'heute fällig',
    en: 'due today',
    fr: "à rendre aujourd'hui",
  },
  toReviewOne: {
    de: '1 Abgabe zu prüfen',
    en: '1 submission to review',
    fr: '1 dépôt à vérifier',
  },
  toReviewMany: {
    de: '{n} Abgaben zu prüfen',
    en: '{n} submissions to review',
    fr: '{n} dépôts à vérifier',
  },
  yourSubmission: {
    de: 'Deine Abgabe',
    en: 'Your submission',
    fr: 'Ton dépôt',
  },
  forecastPersons: {
    de: 'Prognose {n}',
    en: 'forecast {n}',
    fr: 'prévision {n}',
  },
  hofExpects: {
    de: 'Hof rechnet mit {n}',
    en: 'Hof expects {n}',
    fr: 'le Hof prévoit {n}',
  },
  orderEntry: {
    de: 'Bestellung {n}',
    en: 'Order {n}',
    fr: 'Commande {n}',
  },
  removedLine: {
    de: 'gestrichen',
    en: 'removed',
    fr: 'supprimé',
  },
  statusLine: { de: 'Status: {status}', en: 'Status: {status}', fr: 'Statut : {status}' },
  approvalLinkHint: {
    de: 'Das ist dasselbe wie «{accepted}» im Hof-Dashboard. Rückmeldungen und Überarbeitungen gibst du dort.',
    en: 'This is the same as "{accepted}" on the Hof dashboard. Feedback and requests for revision go there.',
    fr: 'C’est la même chose que « {accepted} » dans le tableau de bord du Hof. Les retours et les demandes de révision se font là-bas.',
  },
  infos: {
    de: 'Infos & Hilfsmittel',
    en: 'Infos & resources',
    fr: 'Infos et ressources',
  },
  auditLog: { de: 'Protokoll', en: 'Log', fr: 'Journal' },
  logSearch: {
    de: 'Hof, Person oder Formular',
    en: 'Hof, person or form',
    fr: 'Hof, personne ou formulaire',
  },
  logSearchOfHof: {
    de: 'Person oder Formular',
    en: 'Person or form',
    fr: 'Personne ou formulaire',
  },
  logEmpty: {
    de: 'Noch nichts passiert.',
    en: 'Nothing has happened yet.',
    fr: "Rien ne s'est encore passé.",
  },
  logNoMatch: {
    de: 'Nichts passt zur Suche.',
    en: 'Nothing matches the search.',
    fr: 'Rien ne correspond à la recherche.',
  },
  logMore: { de: 'Mehr anzeigen ({n})', en: 'Show more ({n})', fr: 'Afficher plus ({n})' },
  logNobody: { de: 'System', en: 'System', fr: 'Système' },
  logWithdrawn: { de: 'Zurückgezogen', en: 'Withdrawn', fr: 'Retiré' },
  logAnswersChanged: { de: 'Abgabe bearbeitet', en: 'Submission edited', fr: 'Dépôt modifié' },
  logFormChanged: { de: 'Formular geändert', en: 'Form changed', fr: 'Formulaire modifié' },
  logSettingsChanged: {
    de: 'Einstellungen geändert',
    en: 'Settings changed',
    fr: 'Paramètres modifiés',
  },
  logExported: { de: 'Excel exportiert', en: 'Excel exported', fr: 'Excel exporté' },
  logSubmittedBy: { de: 'Abgegeben von', en: 'Handed in by', fr: 'Déposé par' },
  logExcluded: {
    de: 'Im Bericht ignorieren',
    en: 'Left out of the report',
    fr: 'Ignoré dans le rapport',
  },
  logArea: { de: 'Reiter', en: 'Tab', fr: 'Onglet' },
  logAreas: { de: 'Reiter', en: 'Tabs', fr: 'Onglets' },
  logDeadline: { de: 'Frist', en: 'Deadline', fr: 'Échéance' },
  logDeadlines: { de: 'Termine', en: 'Deadlines', fr: 'Échéances' },
  logTitle: { de: 'Titel', en: 'Title', fr: 'Titre' },
  logDescription: { de: 'Beschreibung', en: 'Description', fr: 'Description' },
  logText: { de: 'Text', en: 'Text', fr: 'Texte' },
  logIcon: { de: 'Symbol', en: 'Icon', fr: 'Icône' },
  logDocument: { de: 'Dokument', en: 'Document', fr: 'Document' },
  logOrder: { de: 'Reihenfolge', en: 'Order', fr: 'Ordre' },
  logEntries: {
    de: 'Versionen oder Einträge',
    en: 'Versions or entries',
    fr: 'Versions ou entrées',
  },
  logCloses: {
    de: 'Schliesst an der Frist',
    en: 'Closes at the deadline',
    fr: "Ferme à l'échéance",
  },
  logTitleField: { de: 'Feld für den Namen', en: 'Field for the name', fr: 'Champ du nom' },
  logOnlyAvp: { de: 'Nur die AVP gibt ab', en: 'Only the AVP hands in', fr: "Seul l'AVP dépose" },
  logPublicFiles: { de: 'Dateien öffentlich', en: 'Files public', fr: 'Fichiers publics' },
  logPublished: { de: 'Veröffentlicht', en: 'Published', fr: 'Publié' },
  logQuestions: { de: 'Fragen', en: 'Questions', fr: 'Questions' },
  logDeleted: { de: 'Gelöscht', en: 'Deleted', fr: 'Supprimé' },
  logEdited: { de: 'bearbeitet', en: 'edited', fr: 'modifié' },
  logYes: { de: 'ja', en: 'yes', fr: 'oui' },
  logNo: { de: 'nein', en: 'no', fr: 'non' },
  moreReview: { de: 'Weitere Optionen', en: 'More options', fr: 'Plus d’options' },
  changeReview: { de: 'Antwort ändern', en: 'Change the answer', fr: 'Modifier la réponse' },
  sinceDayOne: { de: 'seit 1 Tag', en: 'for 1 day', fr: 'depuis 1 jour' },
  sinceDays: { de: 'seit {n} Tagen', en: 'for {n} days', fr: 'depuis {n} jours' },
  sinceToday: {
    de: 'seit heute',
    en: 'since today',
    fr: "depuis aujourd'hui",
  },
  alreadyAnswered: {
    de: 'Diese Abgabe wartet nicht mehr: Sie wurde beantwortet oder zurückgezogen.',
    en: 'This submission no longer waits: it was answered or withdrawn.',
    fr: 'Ce dépôt n’attend plus : il a été traité ou retiré.',
  },
  nextSubmission: { de: 'Weiter', en: 'Next', fr: 'Suivant' },
  noAnswers: {
    de: 'Diese Abgabe enthält keine Antworten.',
    en: 'This submission holds no answers.',
    fr: 'Ce dépôt ne contient aucune réponse.',
  },
  nextOpen: { de: 'Weiter mit {form}', en: 'Continue with {form}', fr: 'Continuer avec {form}' },
  andToRevise: {
    de: '{n} zu überarbeiten',
    en: '{n} to revise',
    fr: '{n} à réviser',
  },
  openInHof: { de: 'Im Hof öffnen', en: 'Open in the Hof', fr: 'Ouvrir dans le Hof' },
  noHoefe: {
    de: 'Es sind noch keine Höfe erfasst.',
    en: 'No Höfe recorded yet.',
    fr: 'Aucun Hof saisi pour le moment.',
  },
  files: { de: 'Dateien', en: 'Files', fr: 'Fichiers' },
  openHof: {
    de: 'Dashboard von {hof} öffnen',
    en: 'Open the dashboard of {hof}',
    fr: 'Ouvrir le tableau de bord de {hof}',
  },
  acceptArea: { de: 'Alle freigeben', en: 'Accept all', fr: 'Tout valider' },
  acceptAreaDone: {
    de: '{n} Abgaben freigegeben',
    en: '{n} submissions accepted',
    fr: '{n} dépôts validés',
  },
  acceptAreaFailed: {
    de: 'Die Abgaben konnten nicht freigegeben werden.',
    en: 'The submissions could not be accepted.',
    fr: "Les dépôts n'ont pas pu être validés.",
  },
  zipFiles: { de: 'ZIP ({n})', en: 'ZIP ({n})', fr: 'ZIP ({n})' },
  downloadFiles: {
    de: 'Abgaben und Dateien von {hof} als ZIP herunterladen',
    en: 'Download the submissions and files of {hof} as a ZIP',
    fr: 'Télécharger les dépôts et fichiers de {hof} en ZIP',
  },
  entryNumbered: { de: 'Eintrag {n}', en: 'Entry {n}', fr: 'Entrée {n}' },
  pdfArea: { de: 'Bereich', en: 'Area', fr: 'Rubrique' },
  pdfSubmittedAt: { de: 'Eingereicht am', en: 'Submitted on', fr: 'Déposé le' },
  pdfAnswers: { de: 'Antworten', en: 'Answers', fr: 'Réponses' },
  pdfNoAnswers: {
    de: 'Diese Abgabe enthält keine Antworten.',
    en: 'This submission contains no answers.',
    fr: 'Ce dépôt ne contient aucune réponse.',
  },
  pdfFooter: {
    de: 'conveniat27 · Hof-Dashboard · erstellt am {date}',
    en: 'conveniat27 · Hof dashboard · created on {date}',
    fr: 'conveniat27 · Tableau de bord du Hof · créé le {date}',
  },
  pdfPage: { de: 'Seite {n} von {total}', en: 'Page {n} of {total}', fr: 'Page {n} sur {total}' },
  submissionCountOne: { de: '1 Abgabe', en: '1 submission', fr: '1 dépôt' },
  submissionCountMany: { de: '{n} Abgaben', en: '{n} submissions', fr: '{n} dépôts' },
  openCountOne: { de: '1 Abgabe offen', en: '1 submission open', fr: '1 dépôt ouvert' },
  openCountMany: {
    de: '{n} Abgaben offen',
    en: '{n} submissions open',
    fr: '{n} dépôts ouverts',
  },
  progressShort: {
    de: '{done} / {total} abgegeben',
    en: '{done} / {total} handed in',
    fr: '{done} / {total} déposés',
  },
  noDeadline: { de: 'Ohne Frist', en: 'No deadline', fr: 'Sans échéance' },
  doneGroup: { de: 'Erledigt', en: 'Done', fr: 'Terminé' },
  revise: { de: 'Überarbeiten', en: 'Revise', fr: 'Réviser' },
  submissions: { de: 'Abgaben', en: 'Submissions', fr: 'Dépôts' },
  versionsHint: {
    de: 'Es zählt jeweils die neueste.',
    en: 'The newest one counts.',
    fr: 'La plus récente compte.',
  },
  orderHint: {
    de: 'Änderbar bis {date}. Es zählt die neueste Bestellung.',
    en: 'Open to changes until {date}. The newest order counts.',
    fr: "Modifiable jusqu'au {date}. La commande la plus récente compte.",
  },
  formDocuments: { de: 'Unterlagen dazu', en: 'Documents for it', fr: 'Documents associés' },
  yourSubmissions: { de: 'Deine Abgaben', en: 'Your submissions', fr: 'Tes dépôts' },
  hofSubmissions: {
    de: 'Abgaben des Hofs',
    en: "The Hof's submissions",
    fr: 'Dépôts du Hof',
  },
  nothingYet: { de: 'Noch nichts abgegeben', en: 'Nothing handed in yet', fr: 'Rien de déposé' },
  reviewerViews: { de: 'Ansichten', en: 'Views', fr: 'Vues' },
  nothingToReview: {
    de: 'Nichts wartet auf eine Prüfung.',
    en: 'Nothing is waiting for a review.',
    fr: "Rien n'attend de vérification.",
  },
  review: { de: 'Prüfen', en: 'Review', fr: 'Vérifier' },
  acceptHofQuestion: {
    de: '{n} Abgaben von {hof} freigeben und als definitiv markieren? Der Hof kann danach keine neue Version mehr abgeben. Materialbestellungen bestätigst du einzeln.',
    en: 'Accept {n} submissions of {hof} and mark them as final? The Hof can then no longer hand in a new version. Material orders are confirmed one by one.',
    fr: 'Valider {n} dépôts de {hof} et les marquer comme définitifs ? Le Hof ne pourra plus déposer de nouvelle version. Les commandes de matériel se confirment une à une.',
  },
  searchHof: { de: 'Hof suchen', en: 'Search Hof', fr: 'Chercher un Hof' },
  filters: { de: 'Filter', en: 'Filters', fr: 'Filtres' },
  filterToReview: { de: 'Zu prüfen', en: 'To review', fr: 'À vérifier' },
  legendMissing: { de: 'Fehlt', en: 'Missing', fr: 'Manquant' },
  noMatchingHof: {
    de: 'Kein Hof passt zur Suche.',
    en: 'No Hof matches the search.',
    fr: 'Aucun Hof ne correspond à la recherche.',
  },
  orderForm: { de: 'Formular', en: 'Form', fr: 'Formulaire' },
  viewLabel: { de: 'Ansicht', en: 'View', fr: 'Vue' },
  viewTotal: { de: 'Total pro Material', en: 'Total per material', fr: 'Total par matériel' },
  viewPerHof: { de: 'Pro Hof', en: 'Per Hof', fr: 'Par Hof' },
  excelExport: { de: 'Excel-Export', en: 'Excel export', fr: 'Export Excel' },
  material: {
    de: 'Material',
    en: 'Material',
    fr: 'Matériel',
  },
  largestOrder: { de: 'Grösste Bestellung', en: 'Largest order', fr: 'Plus grande commande' },
  showHoefeOf: {
    de: 'Bestellungen pro Hof für {material}',
    en: 'Orders per Hof for {material}',
    fr: 'Commandes par Hof pour {material}',
  },
  orderedCount: {
    de: '{n} von {total} Höfen haben bestellt',
    en: '{n} of {total} Höfe have ordered',
    fr: '{n} Höfe sur {total} ont commandé',
  },
  notOrderedCount: {
    de: '{n} Höfe ohne Bestellung',
    en: '{n} Höfe without an order',
    fr: '{n} Höfe sans commande',
  },
  changedSinceExport: {
    de: 'Geändert seit dem letzten Export',
    en: 'Changed since the last export',
    fr: 'Modifié depuis le dernier export',
  },
  nothingChanged: {
    de: 'Seither hat kein Hof seine Bestellung geändert.',
    en: 'No Hof has changed its order since.',
    fr: "Aucun Hof n'a modifié sa commande depuis.",
  },
  remarks: { de: 'Bemerkungen', en: 'Remarks', fr: 'Remarques' },
  noMaterialForms: {
    de: 'Es ist noch kein Formular mit einer Materialliste mit dem Dashboard verbunden.',
    en: 'No form with a material list is linked to the dashboard yet.',
    fr: "Aucun formulaire avec une liste de matériel n'est encore lié au tableau de bord.",
  },
  exportForms: { de: 'Formulare', en: 'Forms', fr: 'Formulaires' },
  exportAllForms: { de: 'Alle Formulare', en: 'All forms', fr: 'Tous les formulaires' },
  exportCurrentForm: { de: 'Nur {form}', en: 'Only {form}', fr: 'Seulement {form}' },
  exportSheets: { de: 'Tabellenblätter', en: 'Sheets', fr: 'Feuilles' },
  sheetVersions: {
    de: 'Alle Versionen mit Datum',
    en: 'Every version with its date',
    fr: 'Toutes les versions avec leur date',
  },
  exportHint: {
    de: 'Alle im Ressort sehen, wann zuletzt exportiert wurde.',
    en: 'Everyone in the Ressort sees when the last export was.',
    fr: 'Tout le Ressort voit la date du dernier export.',
  },
  exportFailed: {
    de: 'Der Export ist fehlgeschlagen.',
    en: 'The export failed.',
    fr: "L'export a échoué.",
  },
  exportNoSheet: {
    de: 'Wähle mindestens ein Tabellenblatt.',
    en: 'Choose at least one sheet.',
    fr: 'Choisis au moins une feuille.',
  },
  exporting: { de: 'Wird erstellt …', en: 'Creating …', fr: 'Création …' },
  openOrder: {
    de: 'Bestellung von {hof} öffnen',
    en: 'Open the order of {hof}',
    fr: 'Ouvrir la commande de {hof}',
  },
  allMaterialOrders: {
    de: 'Alle Materialbestellungen',
    en: 'All material orders',
    fr: 'Toutes les commandes de matériel',
  },
  hofOrdered: { de: 'Hof bestellt', en: 'Hof ordered', fr: 'Commandé par le Hof' },
  change: { de: 'Änderung', en: 'Change', fr: 'Modification' },
  newLine: { de: 'neu', en: 'new', fr: 'nouveau' },
  reject: { de: 'Zurückweisen', en: 'Send back', fr: 'Renvoyer' },
  reopen: { de: 'Wieder öffnen', en: 'Reopen', fr: 'Rouvrir' },
  orderConfirmed: {
    de: 'Bestätigt und definitiv. Der Hof kann keine neue Version mehr abgeben.',
    en: 'Confirmed and final. The Hof can no longer hand in a new version.',
    fr: 'Confirmée et définitive. Le Hof ne peut plus déposer de nouvelle version.',
  },
  history: { de: 'Verlauf', en: 'History', fr: 'Historique' },
  versionHandedIn: {
    de: 'Version {n} abgegeben',
    en: 'Version {n} handed in',
    fr: 'Version {n} déposée',
  },
  positionsOrdered: {
    de: '{n} Positionen bestellt',
    en: '{n} items ordered',
    fr: '{n} articles commandés',
  },
  remarksChanged: {
    de: 'Bemerkung geändert',
    en: 'Remark changed',
    fr: 'Remarque modifiée',
  },
  reviewFailed: {
    de: 'Die Antwort konnte nicht gespeichert werden.',
    en: 'The answer could not be saved.',
    fr: "La réponse n'a pas pu être enregistrée.",
  },
  noOrderYet: {
    de: '{hof} hat noch nicht bestellt.',
    en: '{hof} has not ordered yet.',
    fr: "{hof} n'a pas encore commandé.",
  },
  xlsxSection: { de: 'Abschnitt', en: 'Section', fr: 'Section' },
  xlsxMaterial: { de: 'Material', en: 'Material', fr: 'Matériel' },
  xlsxTotal: { de: 'Total', en: 'Total', fr: 'Total' },
  xlsxHoefe: { de: 'Höfe', en: 'Höfe', fr: 'Höfe' },
  xlsxLargest: { de: 'Grösste Bestellung', en: 'Largest order', fr: 'Plus grande commande' },
  xlsxForm: { de: 'Formular', en: 'Form', fr: 'Formulaire' },
  xlsxQuestion: { de: 'Frage', en: 'Question', fr: 'Question' },
  xlsxAnswer: { de: 'Antwort', en: 'Answer', fr: 'Réponse' },
  xlsxSubmittedAt: { de: 'Eingereicht am', en: 'Submitted on', fr: 'Déposé le' },
  xlsxVersion: { de: 'Version', en: 'Version', fr: 'Version' },
  xlsxQuantity: { de: 'Menge', en: 'Quantity', fr: 'Quantité' },
  xlsxPerHof: { de: 'Pro Hof', en: 'Per Hof', fr: 'Par Hof' },
  xlsxVersions: { de: 'Versionen', en: 'Versions', fr: 'Versions' },
  xlsxFilename: {
    de: 'Materialbestellungen',
    en: 'Material orders',
    fr: 'Commandes de matériel',
  },
  regionView: {
    de: 'Regionsansicht, nur lesen',
    en: 'Region view, read only',
    fr: 'Vue de la région, lecture seule',
  },
  regionTitle: { de: 'Region {region}', en: 'Region {region}', fr: 'Région {region}' },
  registrationStatus: { de: 'Anmeldestand', en: 'Registrations', fr: 'Inscriptions' },
  regionRegistered: {
    de: '{registered} von {forecast} erwarteten Personen sind angemeldet ({share}).',
    en: '{registered} of {forecast} expected people are registered ({share}).',
    fr: '{registered} personnes sur {forecast} attendues sont inscrites ({share}).',
  },
  regionRegisteredNoForecast: {
    de: 'Angemeldete Personen: {registered}.',
    en: 'People registered: {registered}.',
    fr: 'Personnes inscrites : {registered}.',
  },
  regionCampShare: {
    de: 'Im ganzen Lager sind es {share}.',
    en: 'Across the camp it is {share}.',
    fr: 'Pour tout le camp, c’est {share}.',
  },
  regionHoefeWithout: {
    de: 'Von {total} Höfen haben {none} noch keine Anmeldung und {open} die Standortbestimmung noch nicht ausgefüllt.',
    en: 'Of {total} Höfe, {none} have no registration yet and {open} have not filled in the Standortbestimmung.',
    fr: 'Sur {total} Hofs, {none} n’ont encore aucune inscription et {open} n’ont pas rempli la Standortbestimmung.',
  },
  regionAsOf: {
    de: 'Stand {date} · Anmeldungen aus dem letzten Cevi.DB-Abgleich · Prognose vom März 2026',
    en: 'As of {date} · registrations from the last Cevi.DB sync · forecast of March 2026',
    fr: 'État au {date} · inscriptions de la dernière synchronisation Cevi.DB · prévision de mars 2026',
  },
  kpiRegistered: { de: 'angemeldet', en: 'registered', fr: 'inscriptions' },
  kpiRegisteredBlocked: {
    de: 'angemeldet, davon {n} blockiert',
    en: 'registered, {n} of them blocked',
    fr: 'inscriptions, dont {n} bloquées',
  },
  kpiNewThisWeek: { de: 'in der letzten Woche', en: 'in the last week', fr: 'la semaine dernière' },
  kpiExpected: {
    de: 'erwartet bis {date}',
    en: 'expected by {date}',
    fr: 'attendues jusqu’au {date}',
  },
  kpiWeeksLeft: {
    de: 'Wochen bis Anmeldeschluss',
    en: 'weeks until registration closes',
    fr: 'semaines jusqu’à la clôture',
  },
  registrationChart: {
    de: 'Anmeldungen bis heute',
    en: 'Registrations so far',
    fr: 'Inscriptions à ce jour',
  },
  registrationChartLabel: {
    de: 'Anmeldungen von {from} am {fromDate} auf {to} am {toDate}',
    en: 'Registrations from {from} on {fromDate} to {to} on {toDate}',
    fr: 'Inscriptions de {from} le {fromDate} à {to} le {toDate}',
  },
  followUps: {
    de: 'Noch nichts angemeldet',
    en: 'Nothing registered yet',
    fr: 'Encore aucune inscription',
  },
  followUpsHint: {
    de: 'Auch die Standortbestimmung fehlt. Grösste Prognose zuerst.',
    en: 'The Standortbestimmung is missing too. Largest forecast first.',
    fr: 'La Standortbestimmung manque aussi. Plus grande prévision en premier.',
  },
  noForecast: { de: 'keine Prognose', en: 'no forecast', fr: 'pas de prévision' },
  abteilungWithoutHof: {
    de: 'Abteilung ohne Hof',
    en: 'Abteilung without a Hof',
    fr: 'Abteilung sans Hof',
  },
  alsoInRegion: { de: 'auch {region}', en: 'also {region}', fr: 'aussi {region}' },
  writeAvp: { de: 'AVP schreiben', en: 'Write to the AVP', fr: 'Écrire à l’AVP' },
  writeAvpOf: {
    de: 'AVP von {hof} schreiben',
    en: 'Write to the AVP of {hof}',
    fr: 'Écrire à l’AVP de {hof}',
  },
  noAvp: { de: 'keine AVP erfasst', en: 'no AVP recorded', fr: 'aucune AVP saisie' },
  regionHoefe: { de: 'Höfe der Region', en: 'Höfe of the region', fr: 'Hofs de la région' },
  noRegionHoefe: {
    de: 'Dieser Region ist noch kein Hof zugeordnet.',
    en: 'No Hof is assigned to this region yet.',
    fr: 'Aucun Hof n’est encore attribué à cette région.',
  },
  filterNoRegistration: { de: 'Ohne Anmeldung', en: 'No registration', fr: 'Sans inscription' },
  filterNoSurvey: {
    de: 'Standortbestimmung offen',
    en: 'Standortbestimmung open',
    fr: 'Standortbestimmung ouverte',
  },
  filterDueSoon: { de: 'Frist läuft ab', en: 'Deadline close', fr: 'Échéance proche' },
  filterShared: { de: 'Mehrere Regionen', en: 'Several regions', fr: 'Plusieurs régions' },
  registrations: { de: 'Anmeldungen', en: 'Registrations', fr: 'Inscriptions' },
  survey: { de: 'Standortbestimmung', en: 'Standortbestimmung', fr: 'Standortbestimmung' },
  surveyDone: { de: 'ausgefüllt', en: 'filled in', fr: 'remplie' },
  surveyOpen: { de: 'offen', en: 'open', fr: 'ouverte' },
  submissionsColumn: { de: 'Abgaben', en: 'Submissions', fr: 'Dépôts' },
  registeredOf: {
    de: '{registered} von {forecast}',
    en: '{registered} of {forecast}',
    fr: '{registered} sur {forecast}',
  },
  growthInWeeks: { de: '+{n} in 4 Wochen', en: '+{n} in 4 weeks', fr: '+{n} en 4 semaines' },
  blockedCount: { de: '{n} blockiert', en: '{n} blocked', fr: '{n} bloquées' },
  dueNext: { de: '{form}: {when}', en: '{form}: {when}', fr: '{form} : {when}' },
  sharedHofNote: {
    de: 'Ein Hof aus mehreren Regionen steht in jeder davon und zählt dort ganz, im ganzen Lager einmal.',
    en: 'A Hof of several regions is listed in each of them and counts there in full, once across the camp.',
    fr: 'Un Hof de plusieurs régions figure dans chacune et y compte entièrement, une seule fois pour tout le camp.',
  },
} satisfies Record<string, StaticTranslationString>;

export type TextKey = keyof typeof text;

/** A translated string with `{name}` placeholders filled in. */
export const translate = (
  key: TextKey,
  locale: Locale,
  values: Record<string, string | number> = {},
): string =>
  Object.entries(values).reduce(
    (result, [name, value]) => result.replaceAll(`{${name}}`, String(value)),
    text[key][locale],
  );

const INTL_LOCALES: Record<Locale, string> = { de: 'de-CH', en: 'en-GB', fr: 'fr-CH' };

/** A count in words, the one or the many form: "1 Abgabe", "3 Abgaben". */
export const translateCount = (n: number, one: TextKey, many: TextKey, locale: Locale): string =>
  n === 1 ? translate(one, locale) : translate(many, locale, { n });

/** A day as the camp writes it, e.g. 31.01.2027. */
export const formatDate = (value: string, locale: Locale): string =>
  new Intl.DateTimeFormat(INTL_LOCALES[locale], {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Europe/Zurich',
  }).format(new Date(value));

/** From here on a day and a month could be read as another year's. */
const YEAR_NEEDED_AFTER_MS = 330 * 24 * 60 * 60 * 1000;

/** A day as people say it, e.g. 31. Jan., with the year only where it could be another. */
export const formatDay = (
  value: string,
  locale: Locale,
  month: 'short' | 'long' = 'short',
): string => {
  const date = new Date(value);
  const far = Math.abs(date.getTime() - Date.now()) > YEAR_NEEDED_AFTER_MS;
  return new Intl.DateTimeFormat(INTL_LOCALES[locale], {
    day: 'numeric',
    month,
    ...(far ? { year: 'numeric' } : {}),
    timeZone: 'Europe/Zurich',
  }).format(date);
};

/** A moment as the camp writes it, e.g. 31.01.2027, 14:05. */
export const formatDateTime = (value: string, locale: Locale): string =>
  new Intl.DateTimeFormat(INTL_LOCALES[locale], {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Zurich',
  }).format(new Date(value));

/** A time of the day, e.g. 14:05. */
export const formatTime = (value: string, locale: Locale): string =>
  new Intl.DateTimeFormat(INTL_LOCALES[locale], {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Zurich',
  }).format(new Date(value));

/** How far away a deadline is, in words: "in 12 days", "today", "3 days overdue". */
export const formatCountdown = (daysLeft: number, locale: Locale): string => {
  if (daysLeft === 0) return translate('today', locale);
  if (daysLeft === 1) return translate('inOneDay', locale);
  if (daysLeft === -1) return translate('oneDayAgo', locale);
  if (daysLeft < 0) return translate('daysAgo', locale, { n: -daysLeft });
  return translate('inDays', locale, { n: daysLeft });
};

/**
 * How much time is left to act before a deadline, in words; once it has passed, only that it
 * has. Unlike a submission that is overdue, a passed deadline asks nothing of the reader.
 */
export const formatTimeLeft = (daysLeft: number, locale: Locale): string =>
  daysLeft < 0 ? translate('deadlinePassed', locale) : formatCountdown(daysLeft, locale);

/** A number as the reader writes it, e.g. 10'000 in Swiss German. */
export const formatNumber = (value: number, locale: Locale): string =>
  new Intl.NumberFormat(INTL_LOCALES[locale]).format(value);

/** A file size in the unit people read it in. */
export const formatFileSize = (bytes: number, locale: Locale): string => {
  const megabytes = bytes / (1024 * 1024);
  // the unit in the reader's words: Mo and ko in French
  const format = (value: number, unit: 'megabyte' | 'kilobyte'): string =>
    new Intl.NumberFormat(INTL_LOCALES[locale], {
      style: 'unit',
      unit,
      unitDisplay: 'short',
      maximumFractionDigits: 1,
    }).format(value);
  return megabytes >= 1
    ? format(megabytes, 'megabyte')
    : format(Math.max(1, Math.round(bytes / 1024)), 'kilobyte');
};
