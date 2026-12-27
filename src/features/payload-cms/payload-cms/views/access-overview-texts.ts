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

  group: { de: 'Gruppe', en: 'Group', fr: 'Groupe' },
  fixedRole: { de: 'Rolle', en: 'Role', fr: 'Rôle' },
  openInCeviDatabase: {
    de: 'in der Cevi.DB öffnen',
    en: 'open in Cevi.DB',
    fr: 'ouvrir dans Cevi.DB',
  },
  person: { de: 'Person', en: 'person', fr: 'personne' },
  people: { de: 'Personen', en: 'people', fr: 'personnes' },
  memberNote: {
    de: 'Gezählt sind Personen, die sich schon einmal angemeldet haben.',
    en: 'Counts people who have logged in at least once.',
    fr: 'Seules les personnes qui se sont déjà connectées sont comptées.',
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
    de: 'Gruppen mit Rolle',
    en: 'Groups with a role',
    fr: 'Groupes avec un rôle',
  },
  noGroupWithRole: {
    de: 'In keiner Gruppe mit Rolle: kein Zugriff auf das Adminpanel.',
    en: 'In no group with a role: no access to the admin panel.',
    fr: "Dans aucun groupe avec un rôle : pas d'accès au panneau d'administration.",
  },
  otherGroups: {
    de: 'weitere Gruppen ohne Rolle',
    en: 'more groups without a role',
    fr: 'autres groupes sans rôle',
  },
  lastSync: {
    de: 'Stand des letzten Abgleichs mit der Cevi.DB: bei der Anmeldung und danach jedes Mal, wenn die Sitzung der Person erneuert wird.',
    en: 'As of the last sync with Cevi.DB: at login, and again whenever the person’s session is renewed.',
    fr: 'État de la dernière synchronisation avec Cevi.DB : à la connexion, puis à chaque renouvellement de la session de la personne.',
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
