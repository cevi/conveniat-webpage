import type { StaticTranslationString } from '@/types/types';

/** What a menu calls each concept page, whose own titles are too long for one. */
export const CONCEPT_PAGE_NAMES = {
  'feature-flags': { de: 'Feature-Flags', en: 'Feature flags', fr: 'Feature flags' },
  helfende: { de: 'Helfende', en: 'Helpers', fr: 'Helpers' },
  infrastruktur: { de: 'Infrastruktur', en: 'Infrastructure', fr: 'Infrastructure' },
  lvz: { de: 'LVZ', en: 'LVZ', fr: 'LVZ' },
  programm: { de: 'Programm', en: 'Programme', fr: 'Programme' },
  sicherheit: { de: 'Sicherheit', en: 'Safety', fr: 'Sécurité' },
  story: { de: 'Story', en: 'Story', fr: 'Histoire' },
  zugriffsrechte: { de: 'Zugriffsrechte', en: 'Access rights', fr: 'Droits d’accès' },
} satisfies Record<string, StaticTranslationString>;

export type ConceptPageSlug = keyof typeof CONCEPT_PAGE_NAMES;
