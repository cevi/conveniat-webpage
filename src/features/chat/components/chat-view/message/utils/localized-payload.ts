import type { Locale } from '@/types/types';

type LocalizedPayload = Partial<Record<Locale, unknown>>;

/**
 * The entries of a payload with one entry per language, in the order a reader gets them: their
 * own language, then German, the one language every announcement has, then the others. The chat
 * list falls back the same way.
 */
export const localizedEntriesOf = (payload: LocalizedPayload, locale: Locale): unknown[] =>
  [payload[locale], payload.de, payload.en, payload.fr].filter(
    (entry) => entry !== undefined && entry !== null,
  );

/** The entry of such a payload the reader gets, undefined when it has none. */
export const localizedEntryOf = (payload: LocalizedPayload, locale: Locale): unknown =>
  localizedEntriesOf(payload, locale)[0];
