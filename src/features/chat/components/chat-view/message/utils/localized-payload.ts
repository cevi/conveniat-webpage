import type { Locale, StaticTranslationString } from '@/types/types';

/**
 * The part of a message payload in the reader's language. An announcement leaves out the
 * languages its editor left empty, and German is the one every announcement has.
 */
export const localizedPayloadOf = (
  payload: Partial<StaticTranslationString>,
  locale: Locale,
): string | undefined => payload[locale] ?? payload.de ?? payload.en ?? payload.fr;
