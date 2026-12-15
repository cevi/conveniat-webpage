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
 * Sections whose addresses name no language: every route below `[locale]/[design]` other than
 * the CMS pages. The app's screens are linked as `/app/...` from every locale, so they follow the
 * language the reader chose, kept in the locale cookie. `go` resolves a short link and `tag` a
 * wristband before any page in a language exists, and the service worker stores `~offline` for
 * whichever language the reader uses. A test keeps this list in step with the route folders.
 */
export const LOCALE_LESS_SECTIONS = new Set([
  'app',
  'go',
  'offline',
  'preview-fallback',
  'tag',
  '~forbidden',
  '~not-found',
  '~offline',
  '~unauthorized',
]);

const isLocaleLessAddress = (request: NextRequest): boolean => {
  const firstSegment = request.nextUrl.pathname.split('/').find((segment) => segment.length > 0);
  return firstSegment !== undefined && LOCALE_LESS_SECTIONS.has(firstSegment);
};

/**
 * Redirects to the same address without the default locale's prefix, which only exists to be
 * dropped: `/de/kontakt` is `/kontakt`.
 */
const dropDefaultLocalePrefix = (request: NextRequest, response: NextResponse): NextResponse => {
  const url = new URL(request.url);
  const pathname = url.pathname.replace(`/${i18nConfig.defaultLocale}`, '');
  url.pathname = pathname === '' ? '/' : pathname;
  url.search = request.nextUrl.search;
  url.hash = request.nextUrl.hash;
  return redirectKeepingCookies(url, response);
};

/**
 * A redirect that keeps the cookies the modules before this one set, among them a rotated session
 * token: without it the browser follows the redirect with a refresh token Cevi.DB already
 * replaced.
 */
const redirectKeepingCookies = (url: URL, response: NextResponse): NextResponse => {
  const redirect = NextResponse.redirect(url);
  for (const cookie of response.headers.getSetCookie())
    redirect.headers.append('set-cookie', cookie);
  return redirect;
};

/**
 * Whether the reader opened this address themselves: typed it, followed a link with a page load,
 * or reloaded. Neither the router nor a script is, not even the service worker downloading pages
 * for offline use. Browsers say so with `Sec-Fetch-Mode`; one too old to send it is judged by the
 * headers the router adds.
 */
const isReaderNavigation = (request: NextRequest): boolean => {
  const mode = request.headers.get('sec-fetch-mode');
  return mode === null ? !isRouterRequest(request) : mode === 'navigate';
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
 * Only the reader's own navigation writes the cookie. A request of the router may be a prefetch
 * of a link the reader only scrolled past: a German page linking to an English one would
 * otherwise switch the app to English. The service worker fetches German pages such as `/` for
 * offline use in the background. Pages the router or the service worker brings record their
 * locale in the browser instead, see `useLocaleCookieSync`.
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
  const isNavigation = isReaderNavigation(request);

  if (urlLocale === i18nConfig.defaultLocale) {
    const redirectResponse = dropDefaultLocalePrefix(request, response);
    if (isNavigation) redirectResponse.cookies.set(Cookie.LOCALE_COOKIE, urlLocale, {});
    return redirectResponse;
  }

  const chosenLocale = cookieLocale ?? i18nConfig.defaultLocale;
  if (
    isNavigation &&
    urlLocale === undefined &&
    request.nextUrl.pathname === '/' &&
    chosenLocale !== i18nConfig.defaultLocale
  ) {
    const homeInChosenLocale = new URL(`/${chosenLocale}`, request.url);
    homeInChosenLocale.search = request.nextUrl.search;
    return redirectKeepingCookies(homeInChosenLocale, response);
  }

  const locale =
    urlLocale ?? (isLocaleLessAddress(request) ? chosenLocale : i18nConfig.defaultLocale);
  const nextResponse = localeReplacingRewrite({
    locale,
    request,
    response,
  });
  if (isNavigation) nextResponse.cookies.set(Cookie.LOCALE_COOKIE, locale, {});
  return next(request, event, nextResponse);
};
