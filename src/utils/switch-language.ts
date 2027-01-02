import { writePreference } from '@/lib/preferences';
import type { Locale } from '@/types/types';
import { Cookie } from '@/types/types';
import Cookies from 'js-cookie';

/**
 * Keeps the reader's language on this device, for the screens whose address names none: the
 * app's, and the homepage a returning reader types. Opening a page never writes it, see
 * `@/proxy/i18n-proxy`. Two years, like any setting the reader makes once.
 *
 * The data saved for offline use is in the language before, so a switch is noted for
 * `useSavedContentLanguage`.
 */
export const rememberLanguage = (locale: Locale): void => {
  const isSwitch = Cookies.get(Cookie.LOCALE_COOKIE) !== locale;
  Cookies.set(Cookie.LOCALE_COOKIE, locale, { expires: 730, path: '/' });
  if (isSwitch) writePreference('language-switched', true);
};

/**
 * Keeps a language the reader picked themselves. Unlike one taken from their phone, it also
 * becomes the language of their account, see `useAccountLanguage`.
 */
export const rememberLanguageChoice = (locale: Locale): void => {
  rememberLanguage(locale);
  writePreference('account-language', 'chosen');
};

/**
 * The address of the current page in another language: its locale prefix replaced, the query
 * kept. A content page's `/de/...` is redirected to the address without the prefix, and a CMS page
 * whose slug differs in that language is redirected to it.
 *
 * A screen of the app keeps its address without a prefix, which shows the language chosen. The
 * copy saved for offline use is found by that address, so the switch replaces it.
 */
export const languageSwitchPath = (locale: Locale, pathname: string, search: string): string => {
  const withoutLocale = pathname.replace(/^\/(de|en|fr)(?=\/|$)/, '').replace(/\/$/, '');
  if (/^\/app(\/|$)/.test(withoutLocale)) return `${withoutLocale}${search}`;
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
