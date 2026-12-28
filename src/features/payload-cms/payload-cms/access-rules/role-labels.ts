import { Roles } from '@/features/payload-cms/payload-cms/access-rules/roles';
import type { StaticTranslationString } from '@/types/types';

/** How the admin panel names each role, wherever an editor reads or picks one. */
export const ROLE_LABELS: Record<Roles, StaticTranslationString> = {
  [Roles.FullAdmin]: { de: 'Admin', en: 'Admin', fr: 'Admin' },
  [Roles.WebCoreTeam]: { de: 'Web-Kernteam', en: 'Web core team', fr: 'Équipe web' },
  [Roles.TranslationTeam]: {
    de: 'Übersetzungsteam',
    en: 'Translation team',
    fr: 'Équipe de traduction',
  },
  [Roles.ProgramTeam]: { de: 'Programmteam', en: 'Programme team', fr: 'Équipe programme' },
  [Roles.BillingTeam]: { de: 'Rechnungswesen', en: 'Billing', fr: 'Facturation' },
  [Roles.MaterialTeam]: { de: 'Materialteam', en: 'Material team', fr: 'Équipe matériel' },
  [Roles.HofDashboardReviewer]: {
    de: 'Hof-Dashboard-Prüfung',
    en: 'Hof dashboard reviewers',
    fr: 'Vérification du tableau de bord des Hofs',
  },
  [Roles.RegionManager]: {
    de: 'Regionsverantwortliche',
    en: 'Region managers',
    fr: 'Responsables de région',
  },
  [Roles.EmergencyCenter]: {
    de: 'Notfallzentrale',
    en: 'Emergency centre',
    fr: 'Centrale d’urgence',
  },
  [Roles.SafetyTeam]: {
    de: 'Sicherheit & Sanität',
    en: 'Security & first aid',
    fr: 'Sécurité & premiers secours',
  },
  [Roles.ForumZentrale]: { de: 'Forum-Zentrale', en: 'Forum Zentrale', fr: 'Zentrale du forum' },
  [Roles.HelperPool]: { de: 'Helferpool', en: 'Helper pool', fr: 'Pool de helpers' },
};

/** What each role opens, in one sentence, for whoever picks one to give. */
export const ROLE_DESCRIPTIONS: Record<Roles, StaticTranslationString> = {
  [Roles.FullAdmin]: {
    de: 'Alles ausser den Rechnungen',
    en: 'Everything except the billing',
    fr: 'Tout sauf la facturation',
  },
  [Roles.WebCoreTeam]: {
    de: 'Inhalte der Webseite und der App verwalten, Support und Forum betreuen',
    en: 'Manage the content of the website and the app, look after support and forum',
    fr: 'Gérer les contenus du site et de l’app, s’occuper du support et du forum',
  },
  [Roles.TranslationTeam]: {
    de: 'Seiten, Formulare, Helfende Jobs und Story bearbeiten, aber nicht löschen',
    en: 'Edit pages, forms, helper jobs and the story, but not delete them',
    fr: 'Modifier pages, formulaires, jobs de helpers et histoire, sans les supprimer',
  },
  [Roles.ProgramTeam]: {
    de: 'Zugeteilte Seiten bearbeiten, Story verwalten, Lagerplatz und Programm ansehen',
    en: 'Edit assigned pages, manage the story, view the campsite and the programme',
    fr: 'Modifier les pages attribuées, gérer l’histoire, voir le terrain et le programme',
  },
  [Roles.BillingTeam]: {
    de: 'Rechnungen und Zahlungen, dazu Höfe und ihre Regionen bearbeiten',
    en: 'Bills and payments, and edit the Höfe and their regions',
    fr: 'Factures et paiements, et modifier les Hofs et leurs régions',
  },
  [Roles.MaterialTeam]: {
    de: 'Materialdepot in der App führen und einrichten',
    en: 'Run and set up the material depot in the app',
    fr: 'Gérer et configurer le dépôt de matériel dans l’app',
  },
  [Roles.HofDashboardReviewer]: {
    de: 'Eingaben der Höfe im Hof-Dashboard prüfen, ohne Adminpanel',
    en: 'Review what the Höfe hand in on the Hof dashboard, without the admin panel',
    fr: 'Vérifier les données des Hofs dans leur tableau de bord, sans panneau d’administration',
  },
  [Roles.RegionManager]: {
    de: 'Stand der Höfe der eigenen Region sehen',
    en: 'See where the Höfe of their region stand',
    fr: 'Voir où en sont les Hofs de leur région',
  },
  [Roles.EmergencyCenter]: {
    de: 'Wird bei einem Notfall alarmiert, wenn niemand Piket hat',
    en: 'Is alerted about an emergency while nobody is on piket duty',
    fr: 'Est alertée en cas d’urgence lorsque personne n’est de piquet',
  },
  [Roles.SafetyTeam]: {
    de: 'NFC-Armbänder in der App lesen und sehen, wem sie gehören',
    en: 'Read NFC wristbands in the app and see whose they are',
    fr: 'Lire les bracelets NFC dans l’app et voir à qui ils appartiennent',
  },
  [Roles.ForumZentrale]: {
    de: 'Alle Themen im Forum der App moderieren',
    en: 'Moderate every topic of the forum in the app',
    fr: 'Modérer tous les thèmes du forum dans l’app',
  },
  [Roles.HelperPool]: {
    de: 'Schichteinsätze planen, Helfende exportieren und im Chat anschreiben',
    en: 'Plan the shifts, export the helpers and write to them in the chat',
    fr: 'Planifier les engagements, exporter les helpers et leur écrire dans le chat',
  },
};
