import type { AccessLevel } from '@/features/payload-cms/payload-cms/utils/access-levels';
import type {
  AccessOperation,
  EntityAccess,
} from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import type { Capability } from '@/features/payload-cms/payload-cms/views/access-overview-data';
import type { Locale, StaticTranslationString } from '@/types/types';

/** Every text of the access overview; its server and browser parts share them. */
export const accessOverviewTexts = {
  title: { de: 'Zugriff', en: 'Access', fr: 'Accès' },
  intro: {
    de: 'Wer darf was, und über welche Cevi.DB-Gruppe. Eine Person erhält die Rechte aller ihrer Gruppen.',
    en: 'Who may do what, and through which Cevi.DB group. A person gets the rights of all their groups.',
    fr: 'Qui peut faire quoi, et par quel groupe Cevi.DB. Une personne cumule les droits de tous ses groupes.',
  },
  tabAreas: { de: 'Bereiche', en: 'Areas', fr: 'Domaines' },
  tabGroups: { de: 'Gruppen', en: 'Groups', fr: 'Groupes' },
  tabPeople: { de: 'Personen', en: 'People', fr: 'Personnes' },

  finderTitle: {
    de: 'Welche Gruppe braucht es für …',
    en: 'Which group is needed for …',
    fr: 'Quel groupe faut-il pour …',
  },
  finderPlaceholder: {
    de: 'Eintrag wählen, z.B. Lagerplatzkarte',
    en: 'Choose an entry, e.g. the campsite map',
    fr: 'Choisir une entrée, p. ex. le plan du terrain',
  },
  finderNoEntry: { de: 'Kein Eintrag gefunden', en: 'No entry found', fr: 'Aucune entrée trouvée' },
  finderNoGroup: {
    de: 'Keine Gruppe darf das.',
    en: 'No group may do this.',
    fr: 'Aucun groupe ne peut faire cela.',
  },
  finderEveryone: {
    de: 'Das darf jede angemeldete Person, es braucht keine Gruppe.',
    en: 'Every logged-in person may do this, no group is needed.',
    fr: 'Toute personne connectée peut le faire, aucun groupe n’est nécessaire.',
  },
  opensInTotal: { de: 'öffnet insgesamt', en: 'opens', fr: 'ouvre au total' },
  alsoOpens: { de: 'dazu', en: 'also', fr: 'en plus' },
  of: { de: 'von', en: 'of', fr: 'sur' },
  only: { de: 'nur', en: 'only', fr: 'seulement' },
  entries: { de: 'Einträge', en: 'entries', fr: 'entrées' },
  entry: { de: 'Eintrag', en: 'entry', fr: 'entrée' },
  ofEntries: { de: 'Einträgen', en: 'entries', fr: 'entrées' },
  search: {
    de: 'Bereich oder Eintrag suchen',
    en: 'Find an area or entry',
    fr: 'Chercher un domaine ou une entrée',
  },
  searchNothing: {
    de: 'Kein Bereich und kein Eintrag gefunden.',
    en: 'No area and no entry found.',
    fr: 'Aucun domaine ni entrée trouvés.',
  },
  nobody: { de: 'Keine Gruppe', en: 'No group', fr: 'Aucun groupe' },
  everyone: {
    de: 'Jede angemeldete Person',
    en: 'Every logged-in person',
    fr: 'Toute personne connectée',
  },
  otherArea: { de: 'Weitere', en: 'Other', fr: 'Autres' },
  internalSection: {
    de: 'Intern (Payload)',
    en: 'Internal (Payload)',
    fr: 'Interne (Payload)',
  },
  internalArea: {
    de: 'Nicht in der Seitenleiste',
    en: 'Not in the sidebar',
    fr: 'Pas dans la barre latérale',
  },
  generalRights: {
    de: 'Allgemeine Rechte',
    en: 'General rights',
    fr: 'Droits généraux',
  },
  collectionRights: {
    de: 'Rechte im Adminpanel',
    en: 'Rights in the admin panel',
    fr: "Droits dans le panneau d'administration",
  },

  rights: { de: 'Rechte', en: 'Rights', fr: 'Droits' },

  reason: { de: 'Warum', en: 'Why', fr: 'Pourquoi' },
  group: { de: 'Gruppe', en: 'Group', fr: 'Groupe' },
  ceviDatabaseGroup: { de: 'Cevi.DB Gruppe', en: 'Cevi.DB group', fr: 'Groupe Cevi.DB' },
  fixedRole: { de: 'Rolle', en: 'Role', fr: 'Rôle' },
  openInCeviDatabase: {
    de: 'in der Cevi.DB öffnen',
    en: 'open in Cevi.DB',
    fr: 'ouvrir dans Cevi.DB',
  },
  person: { de: 'Person', en: 'person', fr: 'personne' },
  people: { de: 'Personen', en: 'people', fr: 'personnes' },
  memberNote: {
    de: 'Wer sich noch nie angemeldet hat, fehlt hier und erhält die Rechte mit der ersten Anmeldung.',
    en: 'Whoever has never logged in is missing here and gets the rights with their first login.',
    fr: 'Les personnes qui ne se sont jamais connectées manquent ici et obtiennent les droits à leur première connexion.',
  },
  neverLoggedIn: {
    de: 'noch nie angemeldet',
    en: 'never logged in',
    fr: 'jamais connectées',
  },
  moreMembers: { de: 'weitere', en: 'more', fr: 'de plus' },
  noAccess: { de: 'Kein Zugriff', en: 'No access', fr: 'Aucun accès' },

  pickerPlaceholder: {
    de: 'Person suchen: Name, Ceviname oder E-Mail',
    en: 'Find a person: name, Cevi name or email',
    fr: 'Chercher une personne : nom, nom Cevi ou e-mail',
  },
  pickerNoResults: { de: 'Niemand gefunden', en: 'Nobody found', fr: 'Aucune personne trouvée' },
  pickerSearchFailed: {
    de: 'Die Suche ist fehlgeschlagen.',
    en: 'The search failed.',
    fr: 'La recherche a échoué.',
  },
  you: { de: 'du', en: 'you', fr: 'toi' },
  groupsWithRole: {
    de: 'Gruppen mit Rechten',
    en: 'Groups with rights',
    fr: 'Groupes avec des droits',
  },
  noGroupWithRole: {
    de: 'In keiner Gruppe mit Rechten: kein Zugriff auf das Adminpanel.',
    en: 'In no group with rights: no access to the admin panel.',
    fr: "Dans aucun groupe avec des droits : pas d'accès au panneau d'administration.",
  },
  otherGroup: {
    de: 'weitere Gruppe ohne Rechte',
    en: 'more group without rights',
    fr: 'autre groupe sans droits',
  },
  otherGroups: {
    de: 'weitere Gruppen ohne Rechte',
    en: 'more groups without rights',
    fr: 'autres groupes sans droits',
  },
  lastSync: {
    de: 'Stand des letzten Abgleichs mit der Cevi.DB: bei der Anmeldung und solange die Person die Website nutzt etwa alle zwei Stunden; die Gruppen unter «conveniat27» zusätzlich jede Stunde.',
    en: 'As of the last sync with Cevi.DB: at login and about every two hours while the person uses the website; the groups under “conveniat27” every hour as well.',
    fr: 'État de la dernière synchronisation avec Cevi.DB : à la connexion, puis environ toutes les deux heures tant que la personne utilise le site ; les groupes sous « conveniat27 » en plus toutes les heures.',
  },
  hofDashboardOf: {
    de: 'Hof-Dashboard von',
    en: 'Hof dashboard of',
    fr: 'Tableau de bord du Hof de',
  },
  may: { de: 'Darf', en: 'May', fr: 'Peut' },
  mayNot: { de: 'Darf nicht', en: 'May not', fr: 'Ne peut pas' },
  via: { de: 'über', en: 'via', fr: 'via' },
  personal: {
    de: 'gilt für diese Person direkt',
    en: 'applies to this person directly',
    fr: 'vaut directement pour cette personne',
  },
  everyoneMay: {
    de: 'Was jede angemeldete Person darf',
    en: 'What every logged-in person may do',
    fr: 'Ce que toute personne connectée peut faire',
  },
  onlySomeEntries: {
    de: 'nur einzelne Einträge',
    en: 'only some entries',
    fr: 'seulement certaines entrées',
  },
  apiOnly: { de: 'nur über die API', en: 'API only', fr: 'API uniquement' },
} as const satisfies Record<string, StaticTranslationString>;

/** The texts of the rights in the forum that come from no role. */
export const forumRightsTexts = {
  title: { de: 'App · Forum', en: 'App · Forum', fr: 'App · Forum' },
  explanation: {
    de: 'Im Forum kommen Rechte nicht nur aus Rollen: Wer Kernteam eines Themas ist oder gerade Piket hat, moderiert. Wer einen Auftrag hat, sieht den Beitrag, antwortet und ändert seinen Status. Jede solche Änderung steht im Forum-Protokoll.',
    en: 'In the forum, rights do not only come from roles: whoever is core team of a topic or on piket duty moderates. Whoever a post was forwarded to sees it, replies and changes its status. Every such change is in the forum protocol.',
    fr: 'Dans le forum, les droits ne viennent pas seulement des rôles : l’équipe centrale d’un thème et le piquet de service modèrent. Qui a une mission voit la publication, y répond et change son statut. Chaque modification de ce type figure dans le protocole du forum.',
  },
  target: { de: 'Thema oder Beitrag', en: 'Topic or post', fr: 'Thème ou publication' },
  allTopics: { de: 'Alle Themen', en: 'All topics', fr: 'Tous les thèmes' },
  moderate: { de: 'Moderieren', en: 'Moderate', fr: 'Modérer' },
  topic: { de: 'Thema', en: 'topic', fr: 'thème' },
  topics: { de: 'Themen', en: 'topics', fr: 'thèmes' },
  assignment: { de: 'Auftrag', en: 'Assignment', fr: 'Mission' },
  post: { de: 'Beitrag', en: 'post', fr: 'publication' },
  posts: { de: 'Beiträge', en: 'posts', fr: 'publications' },
  kernteam: { de: 'Kernteam', en: 'Core team', fr: 'Équipe centrale' },
  topicCreator: {
    de: 'hat das Thema erstellt',
    en: 'created the topic',
    fr: 'a créé le thème',
  },
  piketUntil: { de: 'Piket bis', en: 'Piket until', fr: 'Piquet jusqu’au' },
  assignmentFrom: { de: 'Auftrag von', en: 'Assignment from', fr: 'Mission de' },
  changeKernteam: {
    de: 'Kernteam ändern',
    en: 'Change core team',
    fr: 'Modifier l’équipe',
  },
  changePiket: { de: 'Piket ändern', en: 'Change piket', fr: 'Modifier le piquet' },
  openPost: { de: 'Im Forum', en: 'In the forum', fr: 'Dans le forum' },
  none: {
    de: 'Diese Person hat keine Rechte im Forum. Das Kernteam wird beim Thema gewählt, das Piket im Zeitplan:',
    en: 'This person has no rights in the forum. The core team is chosen on the topic, the piket in the schedule:',
    fr: 'Cette personne n’a aucun droit dans le forum. L’équipe centrale se choisit dans le thème, le piquet dans l’horaire :',
  },
  topicList: { de: 'Forum-Themen', en: 'Forum topics', fr: 'Thèmes du forum' },
  piketList: { de: 'Piket-Zeitpläne', en: 'Piket schedules', fr: 'Horaires de permanence' },
} as const satisfies Record<string, StaticTranslationString>;

/** The texts of giving a group rights and taking them away. */
export const accessGrantTexts = {
  heading: { de: 'Hier vergebene Rechte', en: 'Rights given here', fr: 'Droits attribués ici' },
  give: {
    de: 'Weitere Rechte geben',
    en: 'Give more rights',
    fr: 'Donner d’autres droits',
  },
  giveOther: {
    de: 'Andere Gruppe berechtigen',
    en: 'Give another group rights',
    fr: 'Autoriser un autre groupe',
  },
  title: {
    de: 'Einer Cevi.DB-Gruppe Rechte geben',
    en: 'Give a Cevi.DB group rights',
    fr: 'Donner des droits à un groupe Cevi.DB',
  },
  groupNumber: {
    de: 'Nummer der Cevi.DB-Gruppe',
    en: 'Number of the Cevi.DB group',
    fr: 'Numéro du groupe Cevi.DB',
  },
  groupNumberHint: {
    de: 'Die Zahl in der Adresse der Gruppe: db.cevi.ch/groups/4800',
    en: 'The number in the address of the group: db.cevi.ch/groups/4800',
    fr: 'Le nombre dans l’adresse du groupe : db.cevi.ch/groups/4800',
  },
  entries: {
    de: 'Einzelne Einträge oder Bereiche',
    en: 'Single entries or areas',
    fr: 'Entrées ou domaines particuliers',
  },
  entriesPlaceholder: {
    de: 'Einträge oder ganzen Bereich wählen',
    en: 'Choose entries or a whole area',
    fr: 'Choisir des entrées ou un domaine entier',
  },
  all: { de: 'Alle Einträge', en: 'All entries', fr: 'Toutes les entrées' },
  roles: { de: 'Oder eine ganze Rolle', en: 'Or a whole role', fr: 'Ou un rôle entier' },
  rolesPlaceholder: { de: 'Rolle wählen', en: 'Choose a role', fr: 'Choisir un rôle' },
  rolesHint: {
    de: 'Eine Rolle gibt der Gruppe alles, was die Rolle darf, auch in der App.',
    en: 'A role gives the group everything the role may do, in the app as well.',
    fr: 'Un rôle donne au groupe tout ce que le rôle permet, aussi dans l’app.',
  },
  next: { de: 'Weiter', en: 'Continue', fr: 'Continuer' },
  back: { de: 'Zurück', en: 'Back', fr: 'Retour' },
  personGets: {
    de: 'Person, die sich schon einmal angemeldet hat, erhält damit:',
    en: 'person who has logged in before gets:',
    fr: 'personne qui s’est déjà connectée obtient :',
  },
  peopleGet: {
    de: 'Personen, die sich schon einmal angemeldet haben, erhalten damit:',
    en: 'people who have logged in before get:',
    fr: 'personnes qui se sont déjà connectées obtiennent :',
  },
  consequences: {
    de: 'Wer neu in die Gruppe kommt, erhält die Rechte ebenfalls: spätestens mit der nächsten Anmeldung, bei Gruppen unter «conveniat27» innerhalb einer Stunde. Alle Full Admins werden per E-Mail informiert.',
    en: 'Whoever joins the group gets the rights as well: with their next login at the latest, within an hour for groups under “conveniat27”. All full admins are told by email.',
    fr: 'Toute personne qui rejoint le groupe obtient aussi les droits : au plus tard à sa prochaine connexion, dans l’heure pour les groupes sous « conveniat27 ». Tous les full admins sont informés par e-mail.',
  },
  confirm: { de: 'Rechte geben', en: 'Give the rights', fr: 'Donner les droits' },
  saved: { de: 'Rechte vergeben.', en: 'Rights given.', fr: 'Droits attribués.' },
  remove: { de: 'Entfernen', en: 'Remove', fr: 'Retirer' },
  removeTitle: {
    de: 'Dieses Recht entfernen?',
    en: 'Remove this right?',
    fr: 'Retirer ce droit ?',
  },
  removed: { de: 'Recht entfernt.', en: 'Right removed.', fr: 'Droit retiré.' },
  givenBy: { de: 'vergeben von', en: 'given by', fr: 'attribué par' },
  change: { de: 'Ändern', en: 'Change', fr: 'Modifier' },
  extend: { de: 'Erweitern', en: 'Extend', fr: 'Étendre' },
  giveEntry: { de: 'Recht geben', en: 'Give right', fr: 'Donner un droit' },
  changed: { de: 'Recht geändert.', en: 'Right changed.', fr: 'Droit modifié.' },
  save: { de: 'Speichern', en: 'Save', fr: 'Enregistrer' },
  changeHint: {
    de: 'Bereich aufklappen, um einzelne Rechte zu geben oder zu ändern.',
    en: 'Open an area to give or change single rights.',
    fr: 'Ouvrir un domaine pour donner ou modifier des droits particuliers.',
  },
  lockedHint: {
    de: 'Kommt aus der Rolle und bleibt. Du kannst weitere Rechte dazugeben und diese wieder ändern.',
    en: 'Comes with the role and stays. You can add more rights and change those again.',
    fr: 'Vient du rôle et reste. Tu peux ajouter d’autres droits et les modifier ensuite.',
  },
  roleFixed: {
    de: 'auf dem Server festgelegt, hier nicht änderbar',
    en: 'set on the server, cannot be changed here',
    fr: 'défini sur le serveur, non modifiable ici',
  },
  givenHere: { de: 'Hier vergeben', en: 'Given here', fr: 'Attribué ici' },
  fromOneRole: {
    de: 'Aus einer der Rollen',
    en: 'From one of the roles',
    fr: 'D’un des rôles',
  },
  origin: { de: 'Woher', en: 'From', fr: 'Origine' },
  notGrantable: {
    de: 'hier nicht vergebbar',
    en: 'cannot be given here',
    fr: 'ne peut pas être attribué ici',
  },
  roleStays: {
    de: 'Was die Rolle gibt, bleibt. Hier kannst du es nur erweitern.',
    en: 'What the role gives stays. Here you can only extend it.',
    fr: 'Ce que le rôle donne reste. Ici, tu peux seulement l’étendre.',
  },
  noAccessHint: {
    de: 'Kein Recht über diese Gruppe',
    en: 'No right through this group',
    fr: 'Aucun droit par ce groupe',
  },
  levelHints: {
    view: {
      de: 'Lesen, auch Entwürfe und alte Versionen',
      en: 'Read, drafts and old versions included',
      fr: 'Lire, y compris les brouillons et anciennes versions',
    },
    edit: {
      de: 'Ansehen und Bestehendes ändern',
      en: 'View, and change what is there',
      fr: 'Voir et modifier l’existant',
    },
    manage: {
      de: 'Bearbeiten, dazu erstellen und löschen',
      en: 'Edit, and create and delete',
      fr: 'Modifier, créer et supprimer',
    },
  },
} as const satisfies Record<
  string,
  StaticTranslationString | Record<AccessLevel, StaticTranslationString>
>;

export const levelLabels: Record<AccessLevel, StaticTranslationString> = {
  view: { de: 'Ansehen', en: 'View', fr: 'Voir' },
  edit: { de: 'Bearbeiten', en: 'Edit', fr: 'Modifier' },
  manage: { de: 'Verwalten', en: 'Manage', fr: 'Gérer' },
};

export const levelExplanation: StaticTranslationString = {
  de: 'Verwalten heisst auch erstellen oder löschen.',
  en: 'Manage includes creating or deleting.',
  fr: 'Gérer comprend créer ou supprimer.',
};

const operationLabels: Record<AccessOperation, StaticTranslationString> = {
  read: { de: 'Lesen', en: 'Read', fr: 'Lire' },
  create: { de: 'Erstellen', en: 'Create', fr: 'Créer' },
  update: { de: 'Bearbeiten', en: 'Edit', fr: 'Modifier' },
  delete: { de: 'Löschen', en: 'Delete', fr: 'Supprimer' },
  readVersions: { de: 'Versionen lesen', en: 'Read versions', fr: 'Lire les versions' },
};

export const capabilityLabels: Record<Capability, StaticTranslationString> = {
  adminPanel: {
    de: 'Adminpanel öffnen',
    en: 'Open the admin panel',
    fr: "Ouvrir le panneau d'administration",
  },
  editor: {
    de: 'Vorschau-Links erstellen, automatisch übersetzen',
    en: 'Create preview links, translate automatically',
    fr: 'Créer des liens d’aperçu, traduire automatiquement',
  },
  materialDepot: {
    de: 'Materialdepot in der App führen',
    en: 'Run the material depot in the app',
    fr: "Gérer le dépôt de matériel dans l'app",
  },
  forumZentrale: {
    de: 'Forum-Zentrale: jedes Thema moderieren',
    en: 'Forum Zentrale: moderate every topic',
    fr: 'Zentrale du forum : modérer chaque thème',
  },
  alertReader: {
    de: 'Notfall-Alarme mitlesen',
    en: 'Read along on emergency alerts',
    fr: 'Suivre les alertes d’urgence',
  },
  alertHandler: {
    de: 'Notfall-Alarme beantworten und abschliessen',
    en: 'Answer and close emergency alerts',
    fr: 'Répondre aux alertes d’urgence et les clore',
  },
  hofDashboard: {
    de: 'Hof-Dashboard prüfen',
    en: 'Review the Hof dashboard',
    fr: 'Vérifier le tableau de bord des Hofs',
  },
  regionOverview: {
    de: 'Stand der Höfe der eigenen Region sehen',
    en: 'See where the Höfe of the own region stand',
    fr: 'Voir où en sont les Hofs de sa région',
  },
  wristbandReader: {
    de: 'NFC-Armbänder lesen',
    en: 'Read the NFC wristbands',
    fr: 'Lire les bracelets NFC',
  },
  wristbandAdmin: {
    de: 'NFC-Armbänder aller Höfe programmieren und vergeben',
    en: 'Program and hand out the NFC wristbands of every Hof',
    fr: 'Programmer et attribuer les bracelets NFC de tous les Hofs',
  },
};

/** The single operations of an entry in words, the exact rights behind its level. */
export const describeRights = (access: EntityAccess, locale: Locale): string =>
  (Object.keys(operationLabels) as AccessOperation[])
    .filter((operation) => (access.operations[operation] ?? 'denied') !== 'denied')
    .map((operation) =>
      access.operations[operation] === 'conditional'
        ? `${operationLabels[operation][locale]} (${accessOverviewTexts.onlySomeEntries[locale]})`
        : operationLabels[operation][locale],
    )
    .join(', ');
