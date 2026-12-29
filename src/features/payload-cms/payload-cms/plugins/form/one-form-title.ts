import { LOCALE } from '@/features/payload-cms/payload-cms/locales';

/** Whether a stored title is one per language, `{ de, fr, en }`, and not one name for all. */
export const isTitlePerLanguage = (stored: unknown): stored is Record<string, unknown> =>
  typeof stored === 'object' && stored !== null;

/** Whether a stored text says something, so neither missing nor blank. */
export const isFilledText = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '';

/**
 * The one name of a form whose title is stored per language: the German one, else the French,
 * else the English. The order does not depend on the languages a deployment serves, so a name is
 * found whenever there is one.
 *
 * @param titles the title in every language
 * @returns the name, or undefined when no language has one, as in a draft
 */
export const oneFormTitle = (titles: Record<string, unknown>): string | undefined =>
  [LOCALE.DE, LOCALE.FR, LOCALE.EN]
    .map((locale) => titles[locale])
    .find((title) => isFilledText(title));
