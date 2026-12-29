import type { Locale, StaticTranslationString } from '@/types/types';

/**
 * The entry of a payload with one entry per language that the reader gets: their own language,
 * then English, then whichever there is. An editor has to write an announcement in German only.
 */
export const localizedEntryOf = (
  payload: Partial<StaticTranslationString>,
  locale: Locale,
): unknown => payload[locale] ?? payload.en ?? payload.de ?? payload.fr;
