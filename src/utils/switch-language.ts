import type { Locale } from '@/types/types';
import { Cookie } from '@/types/types';
import Cookies from 'js-cookie';

/**
 * Keeps a language the reader chose, for the screens whose address names none: the app's, and
 * the homepage a returning reader types. Only a choice writes it, never opening a page, see
 * `@/proxy/i18n-proxy`. Two years, like any setting the reader makes once.
 */
export const rememberLanguageChoice = (locale: Locale): void => {
  Cookies.set(Cookie.LOCALE_COOKIE, locale, { expires: 730, path: '/' });
};

/**
 * The address of the current page in another language: its locale prefix replaced, the query
 * kept. A content page's `/de/...` is redirected to the address without the prefix, and a CMS page
 * whose slug differs in that language is redirected to it.
 */
export const languageSwitchPath = (locale: Locale, pathname: string, search: string): string => {
  const withoutLocale = pathname.replace(/^\/(de|en|fr)(?=\/|$)/, '').replace(/\/$/, '');
  return `/${locale}${withoutLocale}${search}`;
};

/**
 * Switches the page to another language and remembers the choice. A full page load: the router
 * keeps the pages it already has in the old language.
 */
export const switchLanguage = (locale: Locale): void => {
  rememberLanguageChoice(locale);
  globalThis.location.assign(
    languageSwitchPath(locale, globalThis.location.pathname, globalThis.location.search),
  );
};
