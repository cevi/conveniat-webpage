import { enabledLocales } from '@/features/payload-cms/payload-cms/locales';
import type { ProxyModule } from '@/proxy/types';
import { getLocaleFromUrl } from '@/proxy/utils/get-locale-from-url';
import type { Locale } from '@/types/types';
import { Cookie, Header, i18nConfig } from '@/types/types';
import { isRouterRequest } from '@/utils/is-router-request';
import { type NextRequest, NextResponse } from 'next/server';

/**
 * Adds a prefix to the rewrite URL in the response.
 *
 * Example: If the rewrite URL is "/about" and the prefix is "de",
 * the resulting rewrite URL will be "/de/about".
 *
 *
 * @returns A new NextResponse with the modified rewrite URL
 *
 * @param config - Configuration object
 * @param config.prefix - The prefix to add to the rewrite URL
 * @param config.request - The original NextRequest
 * @param config.response - The original NextResponse
 */
const supportedLocales = new Set<string>(enabledLocales);

const isSupportedLocale = (value: string | undefined): value is Locale =>
  value !== undefined && supportedLocales.has(value);

export const localeReplacingRewrite = (config: {
  locale: string;
  request: NextRequest;
  response: NextResponse<unknown>;
}): NextResponse<unknown> => {
  const { locale, request, response } = config;

  const validLocales = new Set<string>(enabledLocales);
  const pathname = new URL(response.headers.get(Header.MIDDLEWARE_REWRITES) ?? request.url)
    .pathname;

  const segments = pathname.split('/').filter((segment) => segment.length > 0);
  const localeSegment = segments[0];
  const isValidLocaleSegment = localeSegment !== undefined && validLocales.has(localeSegment);

  const remainingSegments = isValidLocaleSegment ? segments.slice(1) : segments;

  const newPathname = `/${[locale, ...remainingSegments].join('/')}`;
  const newUrl = new URL(newPathname, request.url);
  newUrl.search = request.nextUrl.search;
  return NextResponse.rewrite(newUrl, response);
};

/**
 * Sections whose addresses name no language. They are the app's screens, linked as `/app/...`
 * from every locale, so they follow the language the reader chose, kept in the locale cookie.
 * `go` resolves a short link and `tag` a wristband, both before any page in a language exists.
 */
const LOCALE_LESS_SECTIONS = new Set(['app', 'tag', 'go', 'offline']);

const isLocaleLessAddress = (request: NextRequest): boolean => {
  const firstSegment = request.nextUrl.pathname.split('/').find((segment) => segment.length > 0);
  return firstSegment !== undefined && LOCALE_LESS_SECTIONS.has(firstSegment);
};

/**
 * Redirects to the same address without the default locale's prefix, which only exists to be
 * dropped: `/de/kontakt` is `/kontakt`.
 */
const dropDefaultLocalePrefix = (request: NextRequest): NextResponse => {
  const url = new URL(request.url);
  const pathname = url.pathname.replace(`/${i18nConfig.defaultLocale}`, '');
  url.pathname = pathname === '' ? '/' : pathname;
  url.search = request.nextUrl.search;
  url.hash = request.nextUrl.hash;
  return NextResponse.redirect(url);
};

/**
 *
 * i18n Proxy Module
 *
 * The address decides the language. `/fr/...` and `/en/...` are French and English, and an
 * address without a prefix is German, the default locale. `/de/...` redirects to the address
 * without the prefix. Request rewrites have no effect on the visible URL in the browser; they
 * only change the internal path used to serve the request (`x-middleware-rewrite`), which is
 * always `/{locale}/{original-path}`.
 *
 * The locale cookie keeps the language the reader chose, for the two places whose address
 * cannot name one:
 *  - the app's screens (`/app/...` and the other `LOCALE_LESS_SECTIONS`), rendered in the
 *    cookie's locale;
 *  - the homepage `/`, which a page load redirects to `/en` or `/fr` for a reader who chose
 *    English or French, so that typing the domain brings them home in their language.
 *
 * Examples, with the default locale `de`:
 *
 *  - `/fr/a-propos-de-nous` -> rewrite `/fr/a-propos-de-nous`
 *  - `/ueber-uns` with cookie `fr` -> rewrite `/de/ueber-uns`
 *  - `/app/schedule` with cookie `fr` -> rewrite `/fr/app/schedule`
 *  - `/` with cookie `en`, a page load -> redirect `/en`
 *  - `/de/kontakt` -> redirect `/kontakt`
 *
 * Because an address shows one language whatever the reader's cookie, every cache keyed by the
 * address agrees with what it holds: the router's, the browser's HTTP cache and the service
 * worker's.
 *
 * Only a page load writes the cookie. A request of the router may be a prefetch of a link the
 * reader only scrolled past: a German page linking to an English one would otherwise switch the
 * app to English. Soft navigations record their locale in the browser instead, see
 * `useLocaleCookieSync`.
 *
 * @param next
 */
export const i18nProxy: ProxyModule = (next) => async (request, event, response) => {
  // The cookie is attacker- and history-controlled, so it cannot be trusted to
  // hold a supported locale. An unsupported value would otherwise be rewritten
  // into the path and written straight back to the cookie, making it stick.
  const rawCookieLocale = request.cookies.get(i18nConfig.localeCookie)?.value;
  const cookieLocale = isSupportedLocale(rawCookieLocale) ? rawCookieLocale : undefined;
  const urlLocale = getLocaleFromUrl(request, response);
  const isPageLoad = !isRouterRequest(request);

  if (urlLocale === i18nConfig.defaultLocale) {
    const redirectResponse = dropDefaultLocalePrefix(request);
    if (isPageLoad) redirectResponse.cookies.set(Cookie.LOCALE_COOKIE, urlLocale, {});
    return redirectResponse;
  }

  const chosenLocale = cookieLocale ?? i18nConfig.defaultLocale;
  if (
    isPageLoad &&
    urlLocale === undefined &&
    request.nextUrl.pathname === '/' &&
    chosenLocale !== i18nConfig.defaultLocale
  ) {
    const homeInChosenLocale = new URL(`/${chosenLocale}`, request.url);
    homeInChosenLocale.search = request.nextUrl.search;
    return NextResponse.redirect(homeInChosenLocale);
  }

  const locale =
    urlLocale ?? (isLocaleLessAddress(request) ? chosenLocale : i18nConfig.defaultLocale);
  const nextResponse = localeReplacingRewrite({
    locale,
    request,
    response,
  });
  if (isPageLoad) nextResponse.cookies.set(Cookie.LOCALE_COOKIE, locale, {});
  return next(request, event, nextResponse);
};
