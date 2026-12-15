import type { Locale } from '@/types/types';

export const getLanguagePrefix = (locale: Locale | undefined): string => {
  if (locale === undefined) return '';
  // default lang is german
  return locale === 'de' ? '' : `${locale}`;
};

/**
 * The address of a path in a locale: `/en/search` for English, `/search` for German, which has
 * no prefix. `/de/...` only exists to be redirected, so building one costs the reader a hop.
 *
 * @param locale - the locale of the page
 * @param path - the path without a locale, starting with `/`, or empty for the homepage
 */
export const localizePath = (locale: Locale, path: string): string => {
  const prefix = getLanguagePrefix(locale);
  if (prefix === '') return path === '' ? '/' : path;
  return `/${prefix}${path}`;
};
