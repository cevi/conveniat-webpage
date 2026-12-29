import type { Locale, StaticTranslationString } from '@/types/types';

/**
 * The entry of a payload with one entry per language that the reader gets: their own language,
 * then German, the one language an editor has to write an announcement in, then whichever there is.
 */
export const localizedEntryOf = (
  payload: Partial<StaticTranslationString>,
  locale: Locale,
): unknown => payload[locale] ?? payload.de ?? payload.en ?? payload.fr;
