import type { StaticTranslationString } from '@/types/types';

export const featureFlagTexts = {
  title: { de: 'Feature-Flags', en: 'Feature flags', fr: 'Feature flags' },
  introApp: {
    de: 'Was hier ein- und ausgeschaltet ist, gilt für',
    en: 'What is on and off here applies to',
    fr: 'Ce qui est activé et désactivé ici vaut pour',
  },
  introSwitch: {
    de: '«In der App» schaltest du selbst, zum Beispiel wenn eine Funktion Probleme macht.',
    en: 'You switch “In the app” yourself, for example when a feature causes trouble.',
    fr: 'Tu règles « Dans l’app » toi-même, par exemple quand une fonction pose problème.',
  },
  tabApp: { de: 'In der App', en: 'In the app', fr: 'Dans l’app' },
  tabServer: { de: 'Auf dem Server', en: 'On the server', fr: 'Sur le serveur' },
  whenOff: { de: 'Wenn aus', en: 'When off', fr: 'Si désactivé' },
  changed: { de: 'Geändert', en: 'Changed', fr: 'Modifié' },
  on: { de: 'An', en: 'On', fr: 'Activé' },
  off: { de: 'Aus', en: 'Off', fr: 'Désactivé' },
  guide: { de: 'Anleitung', en: 'Guide', fr: 'Guide' },
  switchOn: { de: 'Einschalten', en: 'Switch on', fr: 'Activer' },
  switchOff: { de: 'Ausschalten', en: 'Switch off', fr: 'Désactiver' },
  askOn: { de: '«{name}» einschalten?', en: 'Switch on “{name}”?', fr: 'Activer « {name} » ?' },
  askOff: {
    de: '«{name}» ausschalten?',
    en: 'Switch off “{name}”?',
    fr: 'Désactiver « {name} » ?',
  },
  appliesToAll: {
    de: 'Das gilt innert Sekunden für alle. Ein Handy, auf dem die App schon offen ist, zeigt ein geändertes Menü erst nach dem Neuladen.',
    en: 'This applies to everyone within seconds. A phone that has the app open shows a changed menu only after a reload.',
    fr: 'Cela vaut pour tout le monde en quelques secondes. Un téléphone où l’app est déjà ouverte ne montre un menu modifié qu’après un rechargement.',
  },
  saving: { de: 'Speichert …', en: 'Saving …', fr: 'Enregistrement …' },
  isOn: {
    de: '«{name}» ist eingeschaltet.',
    en: '“{name}” is on.',
    fr: '« {name} » est activé.',
  },
  isOff: {
    de: '«{name}» ist ausgeschaltet.',
    en: '“{name}” is off.',
    fr: '« {name} » est désactivé.',
  },
  failed: {
    de: 'Das hat nicht geklappt. Versuche es nochmals.',
    en: 'That did not work. Try again.',
    fr: 'Cela n’a pas fonctionné. Réessaie.',
  },
  readOnly: {
    de: 'Diese Werte liest man hier nur. Geändert werden sie auf dem Server, danach startet er neu.',
    en: 'These values can only be read here. They are changed on the server, which then restarts.',
    fr: 'Ces valeurs se lisent seulement ici. On les modifie sur le serveur, qui redémarre ensuite.',
  },
  howToChange: {
    de: 'So ändert man einen Wert',
    en: 'How to change a value',
    fr: 'Comment modifier une valeur',
  },
  variable: { de: 'Variable', en: 'Variable', fr: 'Variable' },
  state: { de: 'Stand', en: 'State', fr: 'État' },
  value: { de: 'Wert', en: 'Value', fr: 'Valeur' },
  neverShown: {
    de: 'Passwörter, Schlüssel und Adressen der Datenbanken zeigt diese Seite nie. Welche Cevi.DB-Gruppe welche Rolle hat, steht unter',
    en: 'This page never shows passwords, keys or the addresses of databases. Which Cevi.DB group has which role is listed under',
    fr: 'Cette page ne montre jamais les mots de passe, les clés ni les adresses des bases de données. Quel groupe Cevi.DB a quel rôle figure sous',
  },
  accessOverview: {
    de: 'Zugriff nach Cevi.DB-Gruppe',
    en: 'Access by Cevi.DB group',
    fr: 'Accès par groupe Cevi.DB',
  },
} as const satisfies Record<string, StaticTranslationString>;
