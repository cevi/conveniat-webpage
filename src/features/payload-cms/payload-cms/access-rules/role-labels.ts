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
    de: 'Einsatzzentrale',
    en: 'Operations centre',
    fr: 'Centrale d’intervention',
  },
  [Roles.SafetyTeam]: {
    de: 'Ressort Sicherheit',
    en: 'Safety team',
    fr: 'Équipe sécurité',
  },
  [Roles.LVZ]: { de: 'LVZ', en: 'LVZ', fr: 'LVZ' },
  [Roles.HelperPool]: { de: 'Helferpool', en: 'Helper pool', fr: 'Pool de helpers' },
  [Roles.InternationalTeam]: {
    de: 'Ressort International',
    en: 'International team',
    fr: 'Équipe internationale',
  },
  [Roles.LogisticsTeam]: {
    de: 'Ressort Logistik',
    en: 'Logistics team',
    fr: 'Équipe logistique',
  },
};

/** What each role opens, in one sentence, for whoever picks one to give. */
export const ROLE_DESCRIPTIONS: Record<Roles, StaticTranslationString> = {
  [Roles.FullAdmin]: {
    de: 'Alles ausser den Rechnungen',
    en: 'Everything except the billing',
    fr: 'Tout sauf la facturation',
  },
  [Roles.WebCoreTeam]: {
    de: 'Inhalte der Webseite und der App verwalten, ausser der Story',
    en: 'Manage the content of the website and the app, except the story',
    fr: 'Gérer les contenus du site et de l’app, sauf l’histoire',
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
    de: 'Notfall-Alarme beantworten und abschliessen, Notfall-Piket planen, NFC-Armbänder lesen; wird alarmiert, wenn niemand Piket hat',
    en: 'Answer and close emergency alerts, plan the emergency piket, read NFC wristbands; is alerted while nobody is on piket duty',
    fr: 'Répondre aux alertes d’urgence et les clore, planifier le piquet d’urgence, lire les bracelets NFC ; est alertée lorsque personne n’est de piquet',
  },
  [Roles.SafetyTeam]: {
    de: 'Notfallkarten und Alarm-Fragen bearbeiten, Notfall-Alarme mitlesen, NFC-Armbänder lesen',
    en: 'Edit the emergency cards and alert questions, read along on emergency alerts, read NFC wristbands',
    fr: 'Modifier les cartes d’urgence et les questions d’alerte, suivre les alertes d’urgence, lire les bracelets NFC',
  },
  [Roles.LVZ]: {
    de: 'Forum betreuen und sein Piket planen, Notfall-Alarme mitlesen',
    en: 'Run the forum and plan its piket, read along on emergency alerts',
    fr: 'S’occuper du forum et planifier son piquet, suivre les alertes d’urgence',
  },
  [Roles.HelperPool]: {
    de: 'Schichteinsätze planen, Helfende exportieren und im Chat anschreiben',
    en: 'Plan the shifts, export the helpers and write to them in the chat',
    fr: 'Planifier les engagements, exporter les helpers et leur écrire dans le chat',
  },
  [Roles.InternationalTeam]: {
    de: 'Konzept-Seiten lesen und beantworten, die für das Ressort International freigegeben sind, ohne Adminpanel',
    en: 'Read and answer the concept pages shared with the international team, without the admin panel',
    fr: 'Lire les pages de concept partagées avec l’équipe internationale et y répondre, sans panneau d’administration',
  },
  [Roles.LogisticsTeam]: {
    de: 'Konzept-Seiten lesen und beantworten, die für das Ressort Logistik freigegeben sind, ohne Adminpanel',
    en: 'Read and answer the concept pages shared with the logistics team, without the admin panel',
    fr: 'Lire les pages de concept partagées avec l’équipe logistique et y répondre, sans panneau d’administration',
  },
};
