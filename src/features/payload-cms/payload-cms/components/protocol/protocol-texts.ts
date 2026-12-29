import type { Locale, StaticTranslationString } from '@/types/types';

/** What every protocol of the admin panel says, whatever its entries are about. */
export const protocolTexts = {
  all: { de: 'Alles', en: 'Everything', fr: 'Tout' },
  time: { de: 'Zeit', en: 'Time', fr: 'Heure' },
  person: { de: 'Person', en: 'Person', fr: 'Personne' },
  what: { de: 'Was', en: 'What', fr: 'Quoi' },
  about: { de: 'Betrifft', en: 'About', fr: 'Concerne' },
  from: { de: 'Von', en: 'From', fr: 'Du' },
  until: { de: 'Bis', en: 'Until', fr: 'Au' },
  filter: { de: 'Filtern', en: 'Filter', fr: 'Filtrer' },
  reset: { de: 'Zurücksetzen', en: 'Reset', fr: 'Réinitialiser' },
  empty: { de: 'Noch keine Einträge.', en: 'No entries yet.', fr: 'Aucune entrée pour l’instant.' },
  emptyFiltered: {
    de: 'Kein Eintrag passt zu diesen Filtern. Setze sie zurück oder wähle einen längeren Zeitraum.',
    en: 'No entry matches these filters. Reset them or choose a longer period.',
    fr: 'Aucune entrée ne correspond à ces filtres. Réinitialise-les ou choisis une période plus longue.',
  },
  older: { de: 'Ältere Einträge', en: 'Older entries', fr: 'Entrées plus anciennes' },
  newest: { de: 'Neueste Einträge', en: 'Newest entries', fr: 'Entrées les plus récentes' },
  failed: { de: 'fehlgeschlagen', en: 'failed', fr: 'échoué' },
} as const satisfies Record<string, StaticTranslationString>;

/** When an entry was written, on the clock in Switzerland. */
export const formatProtocolTime = (date: Date, locale: Locale): string =>
  date.toLocaleString(locale === 'en' ? 'en-GB' : `${locale}-CH`, {
    timeZone: 'Europe/Zurich',
    dateStyle: 'short',
    timeStyle: 'medium',
  });
