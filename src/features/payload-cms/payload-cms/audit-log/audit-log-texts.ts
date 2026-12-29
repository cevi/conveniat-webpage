import type {
  AuditAction,
  AuditArea,
  AuditChannel,
  PrivateChatReason,
} from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import type { StaticTranslationString } from '@/types/types';

export const auditLogTexts = {
  title: { de: 'Protokoll', en: 'Audit log', fr: 'Journal d’audit' },
  intro: {
    de: 'Wer Rechte geändert, Rechnungsdaten geöffnet oder exportiert, private Chats geöffnet und im Adminpanel etwas gespeichert oder gelöscht hat, dazu jede Anfrage mit einem MCP-Schlüssel und höchstens einmal pro Stunde die Zahl der Anfragen ohne gültigen Schlüssel. Einträge lassen sich nicht ändern und verschwinden nach zwei Jahren; auch das Öffnen dieser Seite wird festgehalten.',
    en: 'Who changed rights, opened or exported billing data, opened private chats, and saved or deleted something in the admin panel, and every request made with an MCP key and, at most once an hour, the number of requests without a valid one. Entries cannot be changed and disappear after two years; opening this page is recorded as well.',
    fr: 'Qui a modifié des droits, ouvert ou exporté des données de facturation, ouvert des chats privés, et enregistré ou supprimé quelque chose dans le panneau d’administration, ainsi que chaque requête faite avec une clé MCP et, au plus une fois par heure, le nombre de requêtes sans clé valable. Les entrées ne peuvent pas être modifiées et disparaissent après deux ans ; l’ouverture de cette page est elle aussi enregistrée.',
  },
  all: { de: 'Alles', en: 'Everything', fr: 'Tout' },
  time: { de: 'Zeit', en: 'Time', fr: 'Heure' },
  person: { de: 'Person', en: 'Person', fr: 'Personne' },
  what: { de: 'Was', en: 'What', fr: 'Quoi' },
  about: { de: 'Betrifft', en: 'About', fr: 'Concerne' },
  targetId: { de: 'ID oder Gruppennummer', en: 'ID or group number', fr: 'ID ou numéro de groupe' },
  from: { de: 'Von', en: 'From', fr: 'Du' },
  until: { de: 'Bis', en: 'Until', fr: 'Au' },
  filter: { de: 'Filtern', en: 'Filter', fr: 'Filtrer' },
  reset: { de: 'Zurücksetzen', en: 'Reset', fr: 'Réinitialiser' },
  exportCsv: { de: 'Als CSV exportieren', en: 'Export as CSV', fr: 'Exporter en CSV' },
  empty: { de: 'Noch keine Einträge.', en: 'No entries yet.', fr: 'Aucune entrée pour l’instant.' },
  emptyFiltered: {
    de: 'Kein Eintrag passt zu diesen Filtern. Setze sie zurück oder wähle einen längeren Zeitraum.',
    en: 'No entry matches these filters. Reset them or choose a longer period.',
    fr: 'Aucune entrée ne correspond à ces filtres. Réinitialise-les ou choisis une période plus longue.',
  },
  older: { de: 'Ältere Einträge', en: 'Older entries', fr: 'Entrées plus anciennes' },
  newest: { de: 'Neueste Einträge', en: 'Newest entries', fr: 'Entrées les plus récentes' },
  failed: { de: 'fehlgeschlagen', en: 'failed', fr: 'échoué' },
  roles: { de: 'Rollen', en: 'Roles', fr: 'Rôles' },
  role: { de: 'Rolle', en: 'Role', fr: 'Rôle' },
  exactly: { de: 'Genauer', en: 'Exactly', fr: 'Précisément' },
  details: { de: 'Details', en: 'Details', fr: 'Détails' },
  name: { de: 'Name', en: 'Name', fr: 'Nom' },
  fields: { de: 'Felder', en: 'Fields', fr: 'Champs' },
  filteredBy: { de: 'Gefiltert nach', en: 'Filtered by', fr: 'Filtré par' },
  entries: { de: 'Einträge', en: 'entries', fr: 'entrées' },
  ids: { de: 'IDs', en: 'IDs', fr: 'ID' },
  groupsAdded: { de: 'Neue Gruppen', en: 'New groups', fr: 'Nouveaux groupes' },
  groupsRemoved: { de: 'Entfernte Gruppen', en: 'Removed groups', fr: 'Groupes retirés' },
  mergedUser: {
    de: 'Aufgelöster Benutzer',
    en: 'Merged and deleted user',
    fr: 'Utilisateur fusionné et supprimé',
  },
  chat: { de: 'Chat', en: 'Chat', fr: 'Chat' },
  reason: { de: 'Grund', en: 'Reason', fr: 'Motif' },
  note: { de: 'Begründung', en: 'Explanation', fr: 'Explication' },
  mcpKey: { de: 'MCP-Schlüssel', en: 'MCP key', fr: 'Clé MCP' },
  mcpRequest: { de: 'MCP-Anfrage', en: 'MCP request', fr: 'Requête MCP' },
  requests: { de: 'Anfragen', en: 'requests', fr: 'requêtes' },
  wrongKey: {
    de: 'Mit falschem Schlüssel',
    en: 'With a wrong key',
    fr: 'Avec une clé incorrecte',
  },
  missingKey: { de: 'Ohne Schlüssel', en: 'Without a key', fr: 'Sans clé' },
  mcpServer: { de: 'MCP-Server', en: 'MCP server', fr: 'Serveur MCP' },
  history: { de: 'Verlauf der Rechte', en: 'History of the rights', fr: 'Historique des droits' },
  wholeHistory: { de: 'Ganzer Verlauf', en: 'Whole history', fr: 'Tout l’historique' },
} as const satisfies Record<string, StaticTranslationString>;

export const areaLabels: Record<AuditArea, StaticTranslationString> = {
  access: { de: 'Zugriff', en: 'Access', fr: 'Accès' },
  billing: { de: 'Rechnungen', en: 'Billing', fr: 'Facturation' },
  content: { de: 'Inhalte', en: 'Content', fr: 'Contenus' },
  chat: { de: 'Chats', en: 'Chats', fr: 'Chats' },
  mcp: { de: 'MCP', en: 'MCP', fr: 'MCP' },
  log: { de: 'Protokoll', en: 'Audit log', fr: 'Journal' },
};

export const actionLabels: Record<AuditAction, StaticTranslationString> = {
  'right-given': { de: 'Recht vergeben', en: 'Right given', fr: 'Droit attribué' },
  'right-removed': { de: 'Recht entfernt', en: 'Right removed', fr: 'Droit retiré' },
  'groups-changed': {
    de: 'Gruppen bei der Anmeldung geändert',
    en: 'Groups changed at login',
    fr: 'Groupes modifiés à la connexion',
  },
  'users-merged': {
    de: 'Benutzer zusammengeführt',
    en: 'Users merged',
    fr: 'Utilisateurs fusionnés',
  },
  opened: { de: 'Geöffnet', en: 'Opened', fr: 'Ouvert' },
  listed: { de: 'Liste geöffnet', en: 'List opened', fr: 'Liste ouverte' },
  exported: { de: 'Exportiert', en: 'Exported', fr: 'Exporté' },
  'billing-action': {
    de: 'Rechnungsaktion',
    en: 'Billing action',
    fr: 'Action de facturation',
  },
  created: { de: 'Erstellt', en: 'Created', fr: 'Créé' },
  updated: { de: 'Gespeichert', en: 'Saved', fr: 'Enregistré' },
  published: { de: 'Veröffentlicht', en: 'Published', fr: 'Publié' },
  deleted: { de: 'Gelöscht', en: 'Deleted', fr: 'Supprimé' },
  trashed: {
    de: 'In den Papierkorb gelegt',
    en: 'Moved to the trash',
    fr: 'Mis à la corbeille',
  },
  untrashed: {
    de: 'Aus dem Papierkorb geholt',
    en: 'Taken out of the trash',
    fr: 'Sorti de la corbeille',
  },
  'version-restored': {
    de: 'Ältere Version wiederhergestellt',
    en: 'Older version restored',
    fr: 'Ancienne version restaurée',
  },
  'private-chat-opened': {
    de: 'Privater Chat geöffnet',
    en: 'Private chat opened',
    fr: 'Chat privé ouvert',
  },
  'guest-link-created': {
    de: 'Gast-Link erstellt',
    en: 'Guest link created',
    fr: 'Lien invité créé',
  },
  'guest-link-revoked': {
    de: 'Gast-Link widerrufen',
    en: 'Guest link revoked',
    fr: 'Lien invité révoqué',
  },
  'mcp-request': { de: 'MCP-Anfrage', en: 'MCP request', fr: 'Requête MCP' },
  'mcp-refused': {
    de: 'MCP-Anfragen abgelehnt',
    en: 'MCP requests refused',
    fr: 'Requêtes MCP refusées',
  },
};

export const privateChatReasonLabels: Record<PrivateChatReason, StaticTranslationString> = {
  report: {
    de: 'Meldung eines Mitglieds',
    en: 'Reported by a member',
    fr: 'Signalement d’un membre',
  },
  safety: { de: 'Sicherheit oder Notfall', en: 'Safety or emergency', fr: 'Sécurité ou urgence' },
  technical: { de: 'Technisches Problem', en: 'Technical problem', fr: 'Problème technique' },
  other: { de: 'Anderer Grund', en: 'Another reason', fr: 'Autre motif' },
};

/** How the person came in. The admin panel is the usual way, so it is not named. */
export const channelLabels: Record<AuditChannel, StaticTranslationString | undefined> = {
  admin: undefined,
  mcp: { de: 'über MCP-Schlüssel', en: 'through an MCP key', fr: 'par une clé MCP' },
  login: { de: 'bei der Anmeldung', en: 'at login', fr: 'à la connexion' },
};

/**
 * The exports and billing actions by the last part of their address, or the action in it, and the
 * MCP requests that call none of our tools by their method. A tool is shown by its name.
 */
export const operationLabels: Record<string, StaticTranslationString> = {
  'export-csv': { de: 'CSV-Export', en: 'CSV export', fr: 'Export CSV' },
  'export-xlsx': { de: 'Excel-Export', en: 'Excel export', fr: 'Export Excel' },
  'export-addresses': {
    de: 'Adressliste der SBB-Billette',
    en: 'Address list of the rail tickets',
    fr: 'Liste d’adresses des billets CFF',
  },
  'weekly-report-pdf': { de: 'Wochenbericht', en: 'Weekly report', fr: 'Rapport hebdomadaire' },
  'region-report-pdf': {
    de: 'Bericht nach Region',
    en: 'Report by region',
    fr: 'Rapport par région',
  },
  'double-payments-pdf': {
    de: 'Bericht der Doppelzahlungen',
    en: 'Report of double payments',
    fr: 'Rapport des paiements en double',
  },
  'preview-pdf': { de: 'PDF der Rechnung', en: 'PDF of the bill', fr: 'PDF de la facture' },
  pdf: { de: 'PDF der Rechnung', en: 'PDF of the bill', fr: 'PDF de la facture' },
  sync: {
    de: 'Anmeldungen aus der Cevi.DB geholt',
    en: 'Registrations fetched from Cevi.DB',
    fr: 'Inscriptions récupérées de la Cevi.DB',
  },
  'sync-single': {
    de: 'Eine Anmeldung aus der Cevi.DB geholt',
    en: 'One registration fetched from Cevi.DB',
    fr: 'Une inscription récupérée de la Cevi.DB',
  },
  generate: { de: 'Rechnungen erstellt', en: 'Bills created', fr: 'Factures créées' },
  'regenerate-all': {
    de: 'Alle Rechnungen neu erstellt',
    en: 'All bills created again',
    fr: 'Toutes les factures recréées',
  },
  'regenerate-single': {
    de: 'Rechnung neu erstellt',
    en: 'Bill created again',
    fr: 'Facture recréée',
  },
  'remove-participant': {
    de: 'Person aus den Rechnungen entfernt',
    en: 'Person removed from the bills',
    fr: 'Personne retirée des factures',
  },
  'resolve-review': {
    de: 'Prüfung abgeschlossen',
    en: 'Review resolved',
    fr: 'Vérification terminée',
  },
  send: { de: 'Rechnungen verschickt', en: 'Bills sent', fr: 'Factures envoyées' },
  'send-single': { de: 'Rechnung verschickt', en: 'Bill sent', fr: 'Facture envoyée' },
  'send-pflichtangaben-reminder': {
    de: 'An Pflichtangaben erinnert',
    en: 'Reminder of the required details sent',
    fr: 'Rappel des indications obligatoires envoyé',
  },
  cancel: { de: 'Abgebrochen oder storniert', en: 'Cancelled', fr: 'Annulé' },
  'populate-subevents': {
    de: 'Höfe aus der Cevi.DB geholt',
    en: 'Höfe fetched from Cevi.DB',
    fr: 'Hofs récupérés de la Cevi.DB',
  },
  'resend-failed': {
    de: 'Fehlgeschlagene Mails erneut verschickt',
    en: 'Failed emails sent again',
    fr: 'E-mails échoués renvoyés',
  },
  resend: { de: 'Rechnung erneut verschickt', en: 'Bill sent again', fr: 'Facture renvoyée' },
  reissue: { de: 'Rechnung neu ausgestellt', en: 'Bill issued again', fr: 'Facture réémise' },
  reduce: { de: 'Personen abgemeldet', en: 'Persons deregistered', fr: 'Personnes désinscrites' },
  'mark-paid': { de: 'Als bezahlt markiert', en: 'Marked as paid', fr: 'Marquée comme payée' },
  initialize: { de: 'Verbindung aufgebaut', en: 'Connected', fr: 'Connexion établie' },
  'notifications/initialized': {
    de: 'Verbindung bestätigt',
    en: 'Connection confirmed',
    fr: 'Connexion confirmée',
  },
  'tools/list': { de: 'Werkzeuge aufgelistet', en: 'Tools listed', fr: 'Outils listés' },
  'tools/call': {
    de: 'Unbekanntes Werkzeug aufgerufen',
    en: 'Unknown tool called',
    fr: 'Outil inconnu appelé',
  },
  'open-stream': {
    de: 'Dauerverbindung angefragt',
    en: 'Permanent connection requested',
    fr: 'Connexion permanente demandée',
  },
  unknown: { de: 'Unbekannte Anfrage', en: 'Unknown request', fr: 'Requête inconnue' },
};
