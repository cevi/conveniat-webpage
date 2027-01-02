import { environmentVariables } from '@/config/environment-variables';
import type { ServerVariable } from '@/features/payload-cms/payload-cms/feature-flags/server-variables';
import type { StaticTranslationString } from '@/types/types';

/** One environment variable, as the page shows it: a state, or a value that is no secret. */
export interface ServerSetting {
  label: StaticTranslationString;
  description?: StaticTranslationString;
  variables: ServerVariable[];
  value: boolean | string;
  /** the section of the guide `feature-flags`, as the address names it behind `#thema-` */
  guide: string;
}

export interface ServerSettingGroup {
  id: 'areas' | 'build' | 'keys' | 'testing' | 'values';
  title: StaticTranslationString;
  hint?: StaticTranslationString;
  settings: ServerSetting[];
}

const sectionOf = (topic: string, variable: string): string =>
  `${topic}--${variable.toLowerCase().replaceAll('_', '-')}`;

const isSet = (value: string | undefined): boolean => value !== undefined && value !== '';

const SET: Record<'false' | 'true', StaticTranslationString> = {
  true: { de: 'gesetzt', en: 'set', fr: 'défini' },
  false: { de: 'nicht gesetzt', en: 'not set', fr: 'non défini' },
};

/**
 * What the server was started with, for `/admin/globals/app-feature-flags`. `SERVER_VARIABLES`
 * says what may be shown of each one: of a key only whether it is there leaves this function.
 */
export const listServerSettings = (locale: keyof StaticTranslationString): ServerSettingGroup[] => {
  const area = (
    variable: Extract<keyof typeof environmentVariables, `FEATURE_ENABLE_${string}`>,
    topic: string,
    label: StaticTranslationString,
    description: StaticTranslationString,
  ): ServerSetting => ({
    label,
    description,
    variables: [variable],
    value: environmentVariables[variable],
    guide: sectionOf(topic, variable),
  });
  const storeUrl = (
    variable: 'NEXT_PUBLIC_APP_STORE_URL' | 'NEXT_PUBLIC_PLAY_STORE_URL',
    name: string,
  ): ServerSetting => ({
    label: { de: name, en: name, fr: name },
    description: {
      de: 'Der Knopf auf den Seiten der App',
      en: 'The button on the pages of the app',
      fr: 'Le bouton sur les pages de l’app',
    },
    variables: [variable],
    value: SET[isSet(environmentVariables[variable]) ? 'true' : 'false'][locale],
    guide: sectionOf('build', variable),
  });

  return [
    {
      id: 'areas',
      title: { de: 'Ganze Bereiche', en: 'Whole areas', fr: 'Domaines entiers' },
      settings: [
        area(
          'FEATURE_ENABLE_STORY',
          'env-app',
          { de: 'Story und Challenges', en: 'Story and challenges', fr: 'Histoire et challenges' },
          {
            de: 'Zwei Seiten im Menü der App',
            en: 'Two pages in the menu of the app',
            fr: 'Deux pages dans le menu de l’app',
          },
        ),
        area(
          'FEATURE_ENABLE_NFC_WRISTBANDS',
          'env-app',
          { de: 'Armbänder', en: 'Wristbands', fr: 'Bracelets' },
          { de: 'Verknüpfen und scannen', en: 'Link and scan', fr: 'Lier et scanner' },
        ),
        area(
          'FEATURE_ENABLE_MATERIAL_MANAGEMENT',
          'env-material',
          { de: 'Materialdepot', en: 'Material depot', fr: 'Dépôt de matériel' },
          {
            de: 'In der App und im Admin-Bereich',
            en: 'In the app and in the admin panel',
            fr: 'Dans l’app et dans l’administration',
          },
        ),
        area(
          'FEATURE_ENABLE_PRESENCE_TRACKING',
          'env-material',
          { de: 'Anwesenheit', en: 'Presence', fr: 'Présence' },
          {
            de: '«Auf dem Lagerplatz» in den Einstellungen',
            en: '“On the campsite” in the settings',
            fr: '« Sur le terrain du camp » dans les réglages',
          },
        ),
        area(
          'FEATURE_ENABLE_HOF_DASHBOARD',
          'env-hof',
          { de: 'Hof-Dashboard', en: 'Hof dashboard', fr: 'Tableau de bord du Hof' },
          {
            de: 'Abgaben der Höfe, Push an alle AVP',
            en: 'What the Höfe hand in, push to every AVP',
            fr: 'Documents à remettre par les Höfe, push à tous les AVP',
          },
        ),
        area(
          'FEATURE_ENABLE_VISIT_DAY',
          'env-hof',
          { de: 'Besuchstag', en: 'Visitors’ day', fr: 'Journée des visites' },
          {
            de: 'Anmeldung, Suche und Wochenbericht',
            en: 'Registration, search and weekly report',
            fr: 'Inscription, recherche et rapport hebdomadaire',
          },
        ),
        area(
          'FEATURE_ENABLE_CONCEPT_PAGES',
          'env-admin',
          { de: 'Konzepte', en: 'Concepts', fr: 'Concepts' },
          {
            de: 'Die Seiten unter /konzepte',
            en: 'The pages at /konzepte',
            fr: 'Les pages sous /konzepte',
          },
        ),
        area(
          'FEATURE_ENABLE_REGISTRATION_MANAGEMENT',
          'env-admin',
          { de: 'Cevi.DB-Sitzung', en: 'Cevi.DB session', fr: 'Session Cevi.DB' },
          {
            de: 'Für Rechnungen und Funktionen',
            en: 'For bills and functions',
            fr: 'Pour les factures et les fonctions',
          },
        ),
        area(
          'FEATURE_ENABLE_CAMP_MAP_WMTS',
          'env',
          {
            de: 'Lagerkarte für andere Karten',
            en: 'Camp map for other maps',
            fr: 'Carte du camp pour d’autres cartes',
          },
          {
            de: 'Zum Beispiel für map.geo.admin.ch',
            en: 'For example for map.geo.admin.ch',
            fr: 'Par exemple pour map.geo.admin.ch',
          },
        ),
        area(
          'FEATURE_ENABLE_APP_FEATURE',
          'env',
          {
            de: 'Links und Erinnerungen zum Programm',
            en: 'Links and reminders for the programme',
            fr: 'Liens et rappels du programme',
          },
          {
            de: 'Links auf Karte und Programm, Push vor einem Programmpunkt',
            en: 'Links to the map and the programme, push before an entry',
            fr: 'Liens vers la carte et le programme, push avant une activité',
          },
        ),
        area(
          'FEATURE_ENABLE_WORKFLOWS',
          'env',
          { de: 'Arbeit im Hintergrund', en: 'Background work', fr: 'Travail en arrière-plan' },
          {
            de: 'Mails, Berichte und Abgleiche. Bleibt immer an.',
            en: 'Mails, reports and syncs. Always stays on.',
            fr: 'Mails, rapports et synchronisations. Reste toujours activé.',
          },
        ),
        {
          label: { de: 'Mailversand', en: 'Sending mail', fr: 'Envoi de mails' },
          description: {
            de: 'Aus schreibt der Server Mails nur ins Log',
            en: 'While off, the server only writes mails to its log',
            fr: 'Désactivé, le serveur écrit les mails seulement dans son journal',
          },
          variables: ['ENABLE_NODEMAILER'],
          value: environmentVariables.ENABLE_NODEMAILER,
          guide: sectionOf('weitere', 'ENABLE_NODEMAILER'),
        },
      ],
    },
    {
      id: 'keys',
      title: { de: 'Braucht einen Schlüssel', en: 'Needs a key', fr: 'Nécessite une clé' },
      hint: {
        de: 'An heisst: Ein Schlüssel ist hinterlegt. Der Schlüssel selbst steht nie hier.',
        en: 'On means that a key is set. The key itself is never shown here.',
        fr: 'Activé signifie qu’une clé est enregistrée. La clé elle-même n’apparaît jamais ici.',
      },
      settings: [
        {
          label: { de: 'Rechtschreibprüfung', en: 'Proofreading', fr: 'Correction des textes' },
          description: {
            de: 'Beim Veröffentlichen',
            en: 'When publishing',
            fr: 'Lors de la publication',
          },
          variables: ['GEMINI_API_KEY'],
          value: isSet(environmentVariables.GEMINI_API_KEY),
          guide: sectionOf('weitere', 'GEMINI_API_KEY'),
        },
        {
          label: {
            de: 'Automatische Übersetzung',
            en: 'Automatic translation',
            fr: 'Traduction automatique',
          },
          description: {
            de: 'Im Admin-Bereich und in Chats mit automatischer Übersetzung, wie den Notfall-Chats',
            en: 'In the admin panel and in chats with automatic translation, like the emergency chats',
            fr: 'Dans l’administration et dans les chats avec traduction automatique, comme ceux d’urgence',
          },
          variables: ['GOOGLE_TRANSLATE_API_KEY'],
          value: isSet(environmentVariables.GOOGLE_TRANSLATE_API_KEY),
          guide: sectionOf('weitere', 'GOOGLE_TRANSLATE_API_KEY'),
        },
        {
          label: {
            de: 'Vermittlung für Anrufe',
            en: 'Relay for calls',
            fr: 'Relais pour les appels',
          },
          description: {
            de: 'Wenn sich zwei Handys nicht direkt erreichen',
            en: 'When two phones cannot reach each other directly',
            fr: 'Quand deux téléphones ne peuvent pas se joindre directement',
          },
          variables: ['CALL_TURN_URLS', 'CALL_TURN_SECRET'],
          // the relay is used only with both
          value:
            isSet(environmentVariables.CALL_TURN_URLS) &&
            isSet(environmentVariables.CALL_TURN_SECRET),
          guide: 'weitere--call-turn-urls-und-call-turn-secret',
        },
      ],
    },
    {
      id: 'testing',
      title: { de: 'Nur zum Testen', en: 'Only for testing', fr: 'Uniquement pour tester' },
      hint: {
        de: 'Auf der Seite für alle bleiben beide aus.',
        en: 'Both stay off on the public site.',
        fr: 'Les deux restent désactivés sur le site public.',
      },
      settings: [
        {
          label: {
            de: 'Armbänder ohne Echtheitsprüfung',
            en: 'Wristbands without an originality check',
            fr: 'Bracelets sans contrôle d’authenticité',
          },
          description: {
            de: 'Lässt billige Kleber zum Testen zu',
            en: 'Accepts cheap stickers for testing',
            fr: 'Accepte des autocollants bon marché pour tester',
          },
          variables: ['NFC_ALLOW_UNSIGNED_TAGS'],
          value: environmentVariables.NFC_ALLOW_UNSIGNED_TAGS,
          guide: sectionOf('weitere', 'NFC_ALLOW_UNSIGNED_TAGS'),
        },
        {
          label: {
            de: 'Alle Rechnungen neu erstellen',
            en: 'Create all bills again',
            fr: 'Recréer toutes les factures',
          },
          description: {
            de: 'Überschreibt jede Rechnung und ihre Nummer',
            en: 'Overwrites every bill and its number',
            fr: 'Remplace chaque facture et son numéro',
          },
          variables: ['BILLING_ALLOW_REGENERATE_ALL'],
          value: environmentVariables.BILLING_ALLOW_REGENERATE_ALL,
          guide: sectionOf('weitere', 'BILLING_ALLOW_REGENERATE_ALL'),
        },
      ],
    },
    {
      id: 'values',
      title: { de: 'Werte', en: 'Values', fr: 'Valeurs' },
      settings: [
        {
          label: {
            de: 'Mails aus der Warteschlange',
            en: 'Mails from the queue',
            fr: 'Mails de la file d’attente',
          },
          description: {
            de: 'Höchstens pro Stunde',
            en: 'At most per hour',
            fr: 'Maximum par heure',
          },
          variables: ['BACKGROUND_EMAIL_HOURLY_LIMIT'],
          value: String(environmentVariables.BACKGROUND_EMAIL_HOURLY_LIMIT),
          guide: sectionOf('weitere', 'BACKGROUND_EMAIL_HOURLY_LIMIT'),
        },
        {
          label: {
            de: 'Dauer einer Anmeldung',
            en: 'Length of a login',
            fr: 'Durée d’une connexion',
          },
          description: {
            de: 'Tage, höchstens so viele wie in der Cevi.DB',
            en: 'Days, at most as many as in Cevi.DB',
            fr: 'Jours, au maximum autant que dans Cevi.DB',
          },
          variables: ['CEVI_DB_REFRESH_TOKEN_LIFETIME_DAYS'],
          value: String(environmentVariables.CEVI_DB_REFRESH_TOKEN_LIFETIME_DAYS),
          guide: sectionOf('weitere', 'CEVI_DB_REFRESH_TOKEN_LIFETIME_DAYS'),
        },
        {
          label: {
            de: 'Dauer des Admin-Logins',
            en: 'Length of the admin login',
            fr: 'Durée de la connexion admin',
          },
          description: {
            de: 'Stunden nach der Anmeldung für das Admin Panel',
            en: 'Hours after the login for the admin panel',
            fr: 'Heures après la connexion au panneau d’administration',
          },
          variables: ['ADMIN_MODE_HOURS'],
          value: String(environmentVariables.ADMIN_MODE_HOURS),
          guide: sectionOf('weitere', 'ADMIN_MODE_HOURS'),
        },
        {
          label: {
            de: 'Admin-Login ohne Nutzung',
            en: 'Admin login without use',
            fr: 'Connexion admin sans utilisation',
          },
          description: {
            de: 'Minuten, nach denen er endet',
            en: 'Minutes after which it ends',
            fr: 'Minutes après lesquelles elle se termine',
          },
          variables: ['ADMIN_MODE_IDLE_MINUTES'],
          value: String(environmentVariables.ADMIN_MODE_IDLE_MINUTES),
          guide: sectionOf('weitere', 'ADMIN_MODE_IDLE_MINUTES'),
        },
        {
          label: { de: 'Support-Adresse', en: 'Support address', fr: 'Adresse du support' },
          variables: ['APP_SUPPORT_EMAIL'],
          value: environmentVariables.APP_SUPPORT_EMAIL,
          guide: sectionOf('weitere', 'APP_SUPPORT_EMAIL'),
        },
        {
          label: {
            de: 'Startansicht der Karte: Mitte',
            en: 'First view of the map: centre',
            fr: 'Vue initiale de la carte : centre',
          },
          description: {
            de: 'Länge und Breite',
            en: 'Longitude and latitude',
            fr: 'Longitude et latitude',
          },
          variables: ['CAMP_MAP_INITIAL_MAP_CENTER'],
          value: environmentVariables.CAMP_MAP_INITIAL_MAP_CENTER,
          guide: 'weitere--camp-map-initial',
        },
        {
          label: {
            de: 'Startansicht der Karte: Zoom',
            en: 'First view of the map: zoom',
            fr: 'Vue initiale de la carte : zoom',
          },
          variables: ['CAMP_MAP_INITIAL_ZOOM'],
          value: String(environmentVariables.CAMP_MAP_INITIAL_ZOOM),
          guide: 'weitere--camp-map-initial',
        },
        {
          label: {
            de: 'Startansicht der Karte: Drehung',
            en: 'First view of the map: rotation',
            fr: 'Vue initiale de la carte : rotation',
          },
          description: {
            de: 'Grad im Uhrzeigersinn',
            en: 'Degrees clockwise',
            fr: 'Degrés dans le sens horaire',
          },
          variables: ['CAMP_MAP_INITIAL_BEARING'],
          value: String(environmentVariables.CAMP_MAP_INITIAL_BEARING),
          guide: 'weitere--camp-map-initial',
        },
      ],
    },
    {
      id: 'build',
      title: { de: 'Im Build festgelegt', en: 'Fixed in the build', fr: 'Fixé dans le build' },
      hint: {
        de: 'Diese Werte stecken im Code, den das Handy lädt. Sie ändern sich erst mit einem neuen Build, nicht mit einem Neustart.',
        en: 'These values are part of the code the phone loads. They change with a new build, not with a restart.',
        fr: 'Ces valeurs font partie du code que le téléphone charge. Elles changent avec un nouveau build, pas avec un redémarrage.',
      },
      settings: [
        {
          label: { de: 'Menü der Website', en: 'Menu of the website', fr: 'Menu du site' },
          description: {
            de: 'Oben oder links',
            en: 'At the top or left',
            fr: 'En haut ou à gauche',
          },
          variables: ['NEXT_PUBLIC_NAVIGATION_MODE'],
          value: environmentVariables.NEXT_PUBLIC_NAVIGATION_MODE,
          guide: sectionOf('build', 'NEXT_PUBLIC_NAVIGATION_MODE'),
        },
        {
          label: { de: 'Sprachen', en: 'Languages', fr: 'Langues' },
          variables: ['NEXT_PUBLIC_ENABLED_LOCALES'],
          value: isSet(environmentVariables.NEXT_PUBLIC_ENABLED_LOCALES)
            ? (environmentVariables.NEXT_PUBLIC_ENABLED_LOCALES ?? '')
            : { de: 'alle', en: 'all', fr: 'toutes' }[locale],
          guide: sectionOf('build', 'NEXT_PUBLIC_ENABLED_LOCALES'),
        },
        storeUrl('NEXT_PUBLIC_APP_STORE_URL', 'App Store'),
        storeUrl('NEXT_PUBLIC_PLAY_STORE_URL', 'Google Play'),
        {
          label: {
            de: 'Nummer der Einsatzzentrale',
            en: 'Number of the operations centre',
            fr: 'Numéro de la centrale d’intervention',
          },
          description: {
            de: 'Für Handys, welche die Nummer aus den Alarmeinstellungen noch nie geladen haben. Ohne sie steht dort 112.',
            en: 'For phones that never loaded the number of the alert settings. Without it they show 112.',
            fr: 'Pour les téléphones qui n’ont jamais chargé le numéro des paramètres d’alerte. Sans lui, ils affichent le 112.',
          },
          variables: ['NEXT_PUBLIC_EMERGENCY_PHONE_NUMBER'],
          value: isSet(environmentVariables.NEXT_PUBLIC_EMERGENCY_PHONE_NUMBER)
            ? (environmentVariables.NEXT_PUBLIC_EMERGENCY_PHONE_NUMBER ?? '')
            : SET.false[locale],
          guide: sectionOf('build', 'NEXT_PUBLIC_EMERGENCY_PHONE_NUMBER'),
        },
      ],
    },
  ];
};
