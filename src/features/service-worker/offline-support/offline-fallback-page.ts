import { BUILT_IN_EMERGENCY_PHONE_NUMBER } from '@/config/emergency-phone-number';
import { enabledLocales, LOCALE } from '@/features/payload-cms/payload-cms/locales';
import { phoneNumberToTelHref } from '@/features/payload-cms/utils/phone-number';
import { getCleanAppPath } from '@/features/service-worker/offline-support/rsc-utils';
import type { Locale, StaticTranslationString } from '@/types/types';
import { Cookie, i18nConfig } from '@/types/types';

declare const self: ServiceWorkerGlobalScope & {
  cookieStore?: { get: (name: string) => Promise<{ value: string } | null> };
};

const offlineTitle: StaticTranslationString = {
  de: 'Du bist offline',
  en: "You're offline",
  fr: 'Vous êtes hors ligne',
};

const pageNotAvailable: StaticTranslationString = {
  de: 'Diese Seite ist offline noch nicht verfügbar.',
  en: 'This page is not available offline yet.',
  fr: "Cette page n'est pas encore disponible hors ligne.",
};

const tryAgain: StaticTranslationString = {
  de: 'Erneut versuchen',
  en: 'Try again',
  fr: 'Réessayer',
};

const emergencyCall: StaticTranslationString = {
  de: 'Notruf 112 anrufen',
  en: 'Call emergency number 112',
  fr: 'Appeler le numéro d’urgence 112',
};

const operationsCentreCall: StaticTranslationString = {
  de: 'Einsatzzentrale anrufen',
  en: 'Call the operations centre',
  fr: 'Appeler la centrale d’intervention',
};

const home: StaticTranslationString = {
  de: 'Zu Home',
  en: 'Go to Home',
  fr: 'Aller à l’accueil',
};

const reconnecting: StaticTranslationString = {
  de: 'Verbindung wird wiederhergestellt',
  en: 'Reconnecting',
  fr: 'Reconnexion en cours',
};

/** The locale named by `code`, if it is one this deployment serves. */
export const asEnabledLocale = (code: string | undefined): Locale | undefined =>
  enabledLocales.find((locale) => locale === code?.toLowerCase());

/** `fr-CH` → `fr`: device languages carry a region the app's locales do not. */
const asEnabledLanguage = (language: string): Locale | undefined =>
  asEnabledLocale(language.split('-')[0]);

/**
 * The locale to answer a page request in when the worker has to write the page itself.
 *
 * The reader's language, as far as a worker can see it: a locale prefix in the address, then the
 * locale cookie, then the device language. A German page without a prefix still gets its message
 * in the language the reader chose. A worker cannot read the `Cookie` header, so the cookie comes
 * from the Cookie Store API where the browser has one.
 */
export const offlinePageLocale = async (url: URL): Promise<Locale> => {
  const fromPath = asEnabledLocale(url.pathname.split('/')[1]);
  if (fromPath !== undefined) return fromPath;

  try {
    // Typed as always present, but missing in older Safari and Firefox: the call then throws.
    const cookie = await self.cookieStore.get(Cookie.LOCALE_COOKIE);
    const fromCookie = asEnabledLocale(cookie?.value);
    if (fromCookie !== undefined) return fromCookie;
  } catch {
    // no cookie access in this browser or context, fall through to the device language
  }

  for (const language of navigator.languages) {
    const fromDevice = asEnabledLanguage(language);
    if (fromDevice !== undefined) return fromDevice;
  }

  return LOCALE.DE;
};

/**
 * Whether a page belongs to the app. WebKit names no client for a navigation, so the worker cannot
 * always tell from the page that asks.
 */
export const isAppPage = (url: URL): boolean => getCleanAppPath(url.pathname).startsWith('/app/');

/**
 * The page shown for a page that was never stored for offline use, on a phone that does not have the
 * app's own offline page yet, and on the website. It has the colours of the app. The worker cannot
 * read the alert settings, so it calls the number of the build, or 112 where there is none.
 *
 * @param isInApp whether "Home" is the one of the app or the homepage of the website
 */
export const offlinePageHtml = (locale: Locale, isInApp: boolean): string => {
  const website = locale === i18nConfig.defaultLocale ? '/' : `/${locale}`;
  const number = BUILT_IN_EMERGENCY_PHONE_NUMBER;
  const call =
    number === undefined
      ? `<a class="call" href="tel:112">${emergencyCall[locale]}</a>`
      : `<a class="call" href="${phoneNumberToTelHref(number)}">${operationsCentreCall[locale]}<span>${number}</span></a>`;
  return `<!DOCTYPE html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline | conveniat27</title><style>html{color-scheme:light}body{font-family:Inter,system-ui,-apple-system,sans-serif;background:#f8fafc;color:#3d4841;display:flex;align-items:center;justify-content:center;min-height:100vh;min-height:100dvh;margin:0;text-align:center;padding:16px;box-sizing:border-box}h1{font:700 17px Montserrat,Helvetica,Arial,sans-serif;color:#2f3b33;margin:0 0 4px}p{font-size:15px;line-height:1.5;margin:0 0 16px}button,a{display:flex;align-items:center;justify-content:center;box-sizing:border-box;width:100%;min-height:44px;margin-top:12px;background:#fff;color:#2d342f;border:1px solid #d5dbd6;padding:10px 16px;border-radius:12px;font:600 15px Inter,system-ui,-apple-system,sans-serif;text-decoration:none;cursor:pointer}.call{background:#c41333;border-color:#c41333;color:#fff;flex-direction:column}</style></head><body><div><h1>${offlineTitle[locale]}</h1><p>${pageNotAvailable[locale]}</p>${call}<button onclick="window.location.reload()">${tryAgain[locale]}</button><a href="${isInApp ? '/app/dashboard' : website}">${home[locale]}</a></div><script>addEventListener('online',function(){location.reload()})</script></body></html>`;
};

/** The page shown while a page request that bypasses the worker's caches cannot get through. */
export const reconnectingPageHtml = (locale: Locale): string =>
  `<!DOCTYPE html><html lang="${locale}"><head><meta charset="utf-8"><meta http-equiv="refresh" content="2"></head>` +
  '<body style="font-family:sans-serif;text-align:center;padding-top:100px;background:#f9fafb;color:#6b7280;">' +
  `${reconnecting[locale]}</body></html>`;
