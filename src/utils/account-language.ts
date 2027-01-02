import { enabledLocales } from '@/features/payload-cms/payload-cms/locales';
import type { Locale, StaticTranslationString } from '@/types/types';

const languageNames: Record<Locale, StaticTranslationString> = {
  de: { de: 'Deutsch', en: 'German', fr: 'Allemand' },
  en: { de: 'Englisch', en: 'English', fr: 'Anglais' },
  fr: { de: 'Französisch', en: 'French', fr: 'Français' },
};

/** The name of a language, in the language of the reader. */
export const languageNameOf = (language: Locale, locale: Locale): string =>
  languageNames[language][locale];

/** The language stored for a person, unless it is not known or this deployment does not serve it. */
export const accountLanguageOf = (stored: string | null | undefined): Locale | undefined =>
  enabledLocales.find((locale) => locale === stored);

/**
 * The language of another person, when it is news to the reader: not their own one, and nothing
 * for somebody whose language is not known or a person cached without one.
 */
export const otherLanguageOf = (
  language: Locale | undefined,
  locale: Locale,
): Locale | undefined => (language === locale ? undefined : language);
