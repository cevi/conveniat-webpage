import type {
  AdminSessionEndReason,
  AuditAction,
  AuditArea,
  AuditChannel,
  PrivateChatReason,
} from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import { protocolTexts } from '@/features/payload-cms/payload-cms/components/protocol/protocol-texts';
import type { StaticTranslationString } from '@/types/types';

export const auditLogTexts = {
  ...protocolTexts,
  title: { de: 'Protokoll', en: 'Audit log', fr: 'Journal d’audit' },
  intro: {
    de: 'Wer sich wann und von wo angemeldet und abgemeldet hat, wer Rechte geändert, Personendaten geöffnet, aufgelistet oder exportiert, private Chats geöffnet und im Adminpanel etwas gespeichert oder gelöscht hat, wem ein Zugriff verweigert wurde, dazu jede Anfrage mit einem MCP-Schlüssel und höchstens einmal pro Stunde die Zahl der Anfragen ohne gültigen Schlüssel. Jeder Eintrag nennt das Netz der IP-Adresse und den Browser, die volle Adresse bleibt 90 Tage. Einträge lassen sich nicht ändern und verschwinden nach zwei Jahren; auch das Öffnen dieser Seite wird festgehalten.',
    en: 'Who logged in and out, when and from where, who changed rights, opened, listed or exported personal data, opened private chats, and saved or deleted something in the admin panel, whom an access was refused, and every request made with an MCP key and, at most once an hour, the number of requests without a valid one. Every entry names the network of the IP address and the browser; the full address stays for 90 days. Entries cannot be changed and disappear after two years; opening this page is recorded as well.',
    fr: 'Qui s’est connecté et déconnecté, quand et d’où, qui a modifié des droits, ouvert, listé ou exporté des données personnelles, ouvert des chats privés, et enregistré ou supprimé quelque chose dans le panneau d’administration, à qui un accès a été refusé, ainsi que chaque requête faite avec une clé MCP et, au plus une fois par heure, le nombre de requêtes sans clé valable. Chaque entrée indique le réseau de l’adresse IP et le navigateur ; l’adresse complète reste 90 jours. Les entrées ne peuvent pas être modifiées et disparaissent après deux ans ; l’ouverture de cette page est elle aussi enregistrée.',
  },
  targetId: { de: 'ID oder Gruppennummer', en: 'ID or group number', fr: 'ID ou numéro de groupe' },
  exportCsv: { de: 'Als CSV exportieren', en: 'Export as CSV', fr: 'Exporter en CSV' },
  roles: { de: 'Rollen', en: 'Roles', fr: 'Rôles' },
  role: { de: 'Rolle', en: 'Role', fr: 'Rôle' },
  exactly: { de: 'Genauer', en: 'Exactly', fr: 'Précisément' },
  details: { de: 'Details', en: 'Details', fr: 'Détails' },
  name: { de: 'Name', en: 'Name', fr: 'Nom' },
  fields: { de: 'Felder', en: 'Fields', fr: 'Champs' },
  filteredBy: { de: 'Gefiltert nach', en: 'Filtered by', fr: 'Filtré par' },
  entry: { de: 'Eintrag', en: 'entry', fr: 'entrée' },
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
  denied: { de: 'abgelehnt', en: 'refused', fr: 'refusé' },
  attempts: {
    de: 'Versuche in der Stunde',
    en: 'Attempts within the hour',
    fr: 'Tentatives dans l’heure',
  },
  error: { de: 'Fehler', en: 'Error', fr: 'Erreur' },
  total: { de: 'Treffer insgesamt', en: 'Matches in all', fr: 'Résultats au total' },
  filter: { de: 'Filter', en: 'Filter', fr: 'Filtre' },
  page: { de: 'Seite', en: 'Page', fr: 'Page' },
  limit: { de: 'Pro Seite', en: 'Per page', fr: 'Par page' },
  sort: { de: 'Sortiert nach', en: 'Sorted by', fr: 'Trié par' },
  traceId: { de: 'Trace', en: 'Trace', fr: 'Trace' },
  history: { de: 'Verlauf der Rechte', en: 'History of the rights', fr: 'Historique des droits' },
  wholeHistory: { de: 'Ganzer Verlauf', en: 'Whole history', fr: 'Tout l’historique' },
  session: { de: 'Sitzung', en: 'Session', fr: 'Session' },
  unknownPlace: { de: 'Ort unbekannt', en: 'Unknown place', fr: 'Lieu inconnu' },
  unknownFamily: { de: 'unbekannt', en: 'unknown', fr: 'inconnu' },
  address: { de: 'IP-Adresse', en: 'IP address', fr: 'Adresse IP' },
  network: {
    de: 'Netz der IP-Adresse',
    en: 'Network of the IP address',
    fr: 'Réseau de l’adresse IP',
  },
  userAgent: { de: 'Browserkennung', en: 'User agent', fr: 'Agent utilisateur' },
  failure: { de: 'Fehler', en: 'Error', fr: 'Erreur' },
  cevidbError: { de: 'Antwort der Cevi.DB', en: 'Answer of Cevi.DB', fr: 'Réponse de la Cevi.DB' },
  newDevice: {
    de: 'Neues Gerät oder neuer Ort, gemeldet',
    en: 'New device or place, notified',
    fr: 'Nouvel appareil ou nouveau lieu, notifié',
  },
  endedByCeviDb: {
    de: 'Cevi.DB hat die Sitzung nicht verlängert',
    en: 'Cevi.DB did not renew the session',
    fr: 'La Cevi.DB n’a pas prolongé la session',
  },
  endedByReport: {
    de: 'Nach einer Meldung beendet',
    en: 'Ended after a report',
    fr: 'Terminée après un signalement',
  },
  endedByReuse: {
    de: 'Beendet, weil die Sitzung auch anderswo verwendet wurde',
    en: 'Ended because the session was also used elsewhere',
    fr: 'Terminée, car la session a aussi été utilisée ailleurs',
  },
} as const satisfies Record<string, StaticTranslationString>;

export const areaLabels: Record<AuditArea, StaticTranslationString> = {
  access: { de: 'Zugriff', en: 'Access', fr: 'Accès' },
  billing: { de: 'Rechnungen', en: 'Billing', fr: 'Facturation' },
  content: { de: 'Inhalte', en: 'Content', fr: 'Contenus' },
  chat: { de: 'Chats', en: 'Chats', fr: 'Chats' },
  people: { de: 'Personen in der App', en: 'People in the app', fr: 'Personnes dans l’app' },
  mcp: { de: 'MCP', en: 'MCP', fr: 'MCP' },
  log: { de: 'Protokoll', en: 'Audit log', fr: 'Journal' },
  login: { de: 'Anmeldungen', en: 'Logins', fr: 'Connexions' },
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
  'user-blocked': { de: 'Person gesperrt', en: 'Person blocked', fr: 'Personne bloquée' },
  'user-unblocked': {
    de: 'Sperre einer Person aufgehoben',
    en: 'Person unblocked',
    fr: 'Personne débloquée',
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
  'switched-on': { de: 'Eingeschaltet', en: 'Switched on', fr: 'Activé' },
  'switched-off': { de: 'Ausgeschaltet', en: 'Switched off', fr: 'Désactivé' },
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
  login: { de: 'Angemeldet', en: 'Logged in', fr: 'Connecté' },
  'login-failed': {
    de: 'Anmeldung fehlgeschlagen',
    en: 'Login failed',
    fr: 'Échec de la connexion',
  },
  logout: { de: 'Abgemeldet', en: 'Logged out', fr: 'Déconnecté' },
  'session-ended': { de: 'Sitzung beendet', en: 'Session ended', fr: 'Session terminée' },
  'login-reported': {
    de: 'Anmeldung als fremd gemeldet',
    en: 'Login reported as not theirs',
    fr: 'Connexion signalée comme étrangère',
  },
  'session-revoked': {
    de: 'Sitzung gesperrt',
    en: 'Session revoked',
    fr: 'Session révoquée',
  },
  'admin-mode-started': {
    de: 'Admin-Login gestartet',
    en: 'Admin login started',
    fr: 'Connexion admin démarrée',
  },
  'admin-mode-ended': {
    de: 'Admin-Login beendet',
    en: 'Admin login ended',
    fr: 'Connexion admin terminée',
  },
  'admin-mode-country-changed': {
    de: 'Admin-Login aus einem anderen Land verwendet',
    en: 'Admin login used from another country',
    fr: 'Connexion admin utilisée depuis un autre pays',
  },
};

export const adminModeEndLabels: Record<AdminSessionEndReason, StaticTranslationString> = {
  ended: { de: 'Selbst beendet', en: 'Ended by the person', fr: 'Terminé par la personne' },
  logout: { de: 'Abgemeldet', en: 'Logged out', fr: 'Déconnexion' },
  expired: { de: 'Zeit abgelaufen', en: 'Time ran out', fr: 'Durée écoulée' },
  idle: {
    de: 'Eine Stunde nicht verwendet',
    en: 'Not used for an hour',
    fr: 'Inutilisé pendant une heure',
  },
  reported: {
    de: 'Nach einer Meldung beendet',
    en: 'Ended after a report',
    fr: 'Terminé après un signalement',
  },
  revoked: {
    de: 'Von einem Admin beendet',
    en: 'Ended by an admin',
    fr: 'Terminé par un admin',
  },
  'role-lost': {
    de: 'Keine Rolle des Adminpanels mehr',
    en: 'No role of the admin panel left',
    fr: 'Plus aucun rôle du panneau d’administration',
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
  app: { de: 'in der App', en: 'in the app', fr: 'dans l’app' },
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
  distinct: {
    de: 'Verschiedene Werte eines Felds',
    en: 'Distinct values of a field',
    fr: 'Valeurs distinctes d’un champ',
  },
  versions: { de: 'Ältere Versionen', en: 'Older versions', fr: 'Anciennes versions' },
};
