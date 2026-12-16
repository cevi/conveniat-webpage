import { i18nProxy, LOCALE_LESS_SECTIONS } from '@/proxy/i18n-proxy';
import type { Cookie as CookieType } from '@/types/types';
import { i18nConfig } from '@/types/types';
import type { NextFetchEvent, NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { readdirSync } from 'node:fs';
import path from 'node:path';

import { getLocaleFromUrl } from '@/proxy/utils/get-locale-from-url';

const mockRedirect = jest.fn();
const mockNext = jest.fn();
const mockRewrite = jest.fn();
const mockCookieSet = jest.fn();

jest.mock('@/proxy/utils/get-locale-from-url', () => ({
  getLocaleFromUrl: jest.fn(),
}));

jest.mock('@/features/payload-cms/payload-cms/locales', () => ({
  LOCALE: {
    EN: 'en',
    FR: 'fr',
    DE: 'de',
  },
  enabledLocales: ['en', 'fr', 'de'],
}));

jest.mock('@/types/types', () => {
  const actual: { Cookie: CookieType } = jest.requireActual('@/types/types');

  return {
    ...actual,

    i18nConfig: {
      localeCookie: 'NEXT_LOCALE',
      defaultLocale: 'en',
      locales: ['en', 'fr', 'de'],
    },

    Cookie: {
      LOCALE_COOKIE: 'NEXT_LOCALE',
    },

    Header: {
      MIDDLEWARE_REWRITES: 'x-middleware-rewrite',
      OFFLINE_DOWNLOAD: 'x-offline-download',
    },
  };
});

const mockResponse = {
  cookies: {
    set: jest.fn(), // This is the 'original' response.set, can be ignored
  },
  headers: new Headers(), // Use a real Headers object
} as unknown as NextResponse;

const mockedGetLocaleFromUrl = getLocaleFromUrl as jest.Mock;

function mockRequest(
  url: string,
  cookieLocale?: string,
  headers: Record<string, string> = {},
): NextRequest & { cookies: never } {
  const requestUrl = new URL(url);
  return {
    url: requestUrl.toString(),
    nextUrl: requestUrl,
    headers: new Headers(headers),
    cookies: {
      get: jest.fn((name: string) => {
        if (name === i18nConfig.localeCookie && cookieLocale != undefined) {
          return { value: cookieLocale };
        }
        return;
      }),
    },
  } as unknown as NextRequest & { cookies: never };
}

jest.spyOn(NextResponse, 'redirect').mockImplementation((destination: string | URL) => {
  mockRedirect(destination);
  // Return a mock response that has the cookie-setting function
  return {
    cookies: { set: mockCookieSet },
    headers: new Headers(),
  } as unknown as NextResponse;
});

jest.spyOn(NextResponse, 'rewrite').mockImplementation((destination: string | URL) => {
  mockRewrite(destination);
  // Return a mock response that has the cookie-setting function
  return {
    cookies: { set: mockCookieSet },
  } as unknown as NextResponse;
});

/**
 * Test Suite for i18nProxy.
 *
 * This suite tests the behavior of the i18nProxy proxy in handling internationalization
 * routing based on URL locale prefixes and cookie-stored locales. It mocks all external
 * dependencies to isolate the proxy's logic.
 *
 */
describe('i18n-proxy', () => {
  const handler = i18nProxy(mockNext);

  beforeEach(() => {
    jest.clearAllMocks();
    mockedGetLocaleFromUrl.mockClear();
    mockCookieSet.mockClear();

    // eslint-disable-next-line unicorn/no-useless-undefined
    mockedGetLocaleFromUrl.mockReturnValue(undefined);
  });

  /**
   * Test Case: Default Locale in URL Redirects to Non-Prefixed URL
   *
   * This test verifies that when the URL contains the default locale prefix,
   * the proxy correctly issues a redirect to the same URL without the locale prefix.
   *
   * Example: If the default locale is 'en' and the URL is '/en/products/123',
   * the proxy should redirect to '/products/123'.
   *
   * The test also ensures that query parameters and hash fragments are preserved in the redirect.
   *
   */
  it('Default Locale in URL Redirects to Non-Prefixed URL', async () => {
    // Setup
    mockedGetLocaleFromUrl.mockReturnValue('en');
    const request = mockRequest('https://example.com/en/products/123?sort=new#info', 'fr');

    // Execute
    await handler(request, {} as NextFetchEvent, mockResponse);

    // assert call redirect to URL without locale prefix
    expect(mockRedirect).toHaveBeenCalledTimes(1);
    expect(mockRedirect).toHaveBeenCalledWith(
      new URL('https://example.com/products/123?sort=new#info'),
    );

    expect(mockNext).not.toHaveBeenCalled();
    expect(mockRewrite).not.toHaveBeenCalled(); // Make sure it didn't rewrite
  });

  /**
   * Test Case: Non-Default Locale in URL is Rewritten to Prefixed Path
   *
   * This test verifies that when the URL contains a non-default locale prefix,
   * the proxy correctly rewrites the internal path to include that locale prefix.
   *
   * Example: If the URL is '/fr/products/123', the proxy should rewrite the internal path
   * to '/fr/products/123'. If the default locale is not 'fr'. Essentially,
   * the path remains unchanged and no redirect occurs.
   *
   *
   */
  it('Path With Non-Default Locale is Rewritten to Same Path', async () => {
    // Setup
    mockedGetLocaleFromUrl.mockReturnValue('fr');
    const request = mockRequest('https://example.com/fr/products/123', 'en');

    // Execute
    await handler(request, {} as NextFetchEvent, mockResponse);

    // assert rewrite is called. The new path is /fr/products/123
    expect(mockRewrite).toHaveBeenCalledTimes(1);
    expect(mockRewrite).toHaveBeenCalledWith(
      new URL('https://example.com/fr/products/123'), // localeReplacingRewrite logic keeps the 'fr'
    );

    // Should NOT redirect, SHOULD call next
    expect(mockRedirect).not.toHaveBeenCalled();
    expect(mockNext).toHaveBeenCalledTimes(1);
  });

  /**
   * The app's screens name no language in their address, so they follow the locale the reader
   * chose, kept in the cookie.
   */
  it('An app screen uses the cookie locale for the rewrite', async () => {
    const request = mockRequest('https://example.com/app/schedule', 'de');

    await handler(request, {} as NextFetchEvent, mockResponse);

    expect(mockRewrite).toHaveBeenCalledTimes(1);
    expect(mockRewrite).toHaveBeenCalledWith(new URL('https://example.com/de/app/schedule'));

    // Should NOT redirect, SHOULD call next
    expect(mockRedirect).not.toHaveBeenCalled();
    expect(mockNext).toHaveBeenCalledTimes(1);
  });

  /**
   * A page without a prefix is in the default locale, whatever the cookie says: the address
   * decides the language, so every cache keyed by the address holds one language.
   */
  it('A page without a prefix is in the default locale whatever the cookie', async () => {
    const request = mockRequest('https://example.com/products/123', 'de');

    await handler(request, {} as NextFetchEvent, mockResponse);

    expect(mockRewrite).toHaveBeenCalledWith(new URL('https://example.com/en/products/123'));
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  /**
   * The homepage is where a returning reader types the domain, so a page load takes them to
   * the homepage of the locale they chose.
   */
  it('The homepage redirects a page load to the locale of the cookie', async () => {
    const request = mockRequest('https://example.com/?utm=poster', 'fr');

    await handler(request, {} as NextFetchEvent, mockResponse);

    expect(mockRedirect).toHaveBeenCalledWith(new URL('https://example.com/fr?utm=poster'));
    expect(mockRewrite).not.toHaveBeenCalled();
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('The homepage needs no redirect for the default locale', async () => {
    const request = mockRequest('https://example.com/', 'en');

    await handler(request, {} as NextFetchEvent, mockResponse);

    expect(mockRedirect).not.toHaveBeenCalled();
    expect(mockRewrite).toHaveBeenCalledWith(new URL('https://example.com/en'));
  });

  /**
   * Test Case: Path Without Locale and No Cookie Uses Default Locale for Rewrite
   *
   * This test verifies that when the URL does not contain a locale prefix
   * and there is no locale stored in the cookie, the proxy correctly
   * uses the default locale to rewrite the internal path.
   *
   * Example: If the URL is '/products/123' and there is no cookie locale,
   * the proxy should rewrite the internal path to '/en/products/123'
   * assuming 'en' is the default locale.
   *
   *
   */
  it('Path Without Locale and No Cookie Uses Default Locale for Rewrite', async () => {
    // Setup
    const request = mockRequest('https://example.com/products/123'); // No cookie

    // Execute
    await handler(request, {} as NextFetchEvent, mockResponse);

    // assert rewrite is called with the default locale and prefixed path
    expect(mockRewrite).toHaveBeenCalledTimes(1);
    expect(mockRewrite).toHaveBeenCalledWith(
      new URL('https://example.com/en/products/123'), // Prepends 'en'
    );

    // Should NOT redirect, SHOULD call next
    expect(mockRedirect).not.toHaveBeenCalled();
    expect(mockNext).toHaveBeenCalledTimes(1);
  });

  /**
   * Test Case: Path With Non-Default Locale and Cookie Ignores Cookie Locale
   *
   * This test verifies that when the URL contains a non-default locale prefix,
   * the proxy correctly ignores the locale stored in the cookie and
   * rewrites the internal path based on the URL locale.
   *
   * Example: If the URL is '/fr/products/123' and the cookie locale is 'de',
   * the proxy should rewrite the internal path to '/fr/products/123'.
   *
   */
  it('Path With Non-Default Locale and Cookie Ignores Cookie Locale', async () => {
    // Setup
    mockedGetLocaleFromUrl.mockReturnValue('fr');
    const request = mockRequest('https://example.com/fr/products/123', 'de');

    // Execute
    await handler(request, {} as NextFetchEvent, mockResponse);

    // assert rewrite is called with the URL locale ('fr')
    expect(mockRewrite).toHaveBeenCalledTimes(1);
    expect(mockRewrite).toHaveBeenCalledWith(
      new URL('https://example.com/fr/products/123'), // Keeps 'fr'
    );

    // Should NOT redirect, SHOULD call next
    expect(mockRedirect).not.toHaveBeenCalled();
    expect(mockNext).toHaveBeenCalledTimes(1);
  });

  /**
   * Test Case: Path With Default Locale and Cookie Ignores Cookie Locale
   *
   * This test verifies that when the URL contains the default locale prefix,
   * the proxy correctly issues a redirect to the same URL without the locale prefix,
   * ignoring any locale stored in the cookie.
   *
   * Example: If the default locale is 'en', the URL is '/en/products/123',
   * and the cookie locale is 'fr', the proxy should redirect to '/products/123'.
   */
  it('Path With Default Locale and Cookie Ignores Cookie Locale', async () => {
    // Setup
    mockedGetLocaleFromUrl.mockReturnValue('en');
    const request = mockRequest('https://example.com/en/products/123', 'fr');

    // Execute
    await handler(request, {} as NextFetchEvent, mockResponse);

    // assert call redirect to URL without locale prefix
    expect(mockRedirect).toHaveBeenCalledTimes(1);
    expect(mockRedirect).toHaveBeenCalledWith(new URL('https://example.com/products/123'));

    // Should NOT call next or rewrite
    expect(mockNext).not.toHaveBeenCalled();
    expect(mockRewrite).not.toHaveBeenCalled();
  });

  /**
   * Test Case: Path Without Locale and Invalid Cookie Uses Default Locale for Rewrite
   *
   * This test verifies that when the URL does not contain a locale prefix
   * and the cookie contains an invalid locale, the proxy correctly
   * uses the default locale to rewrite the internal path.
   *
   * Example: If the URL is '/products/123' and the cookie locale is 'es'
   * (which is not in the supported locales), the proxy should rewrite
   * the internal path to '/en/products/123' assuming 'en' is the default locale.
   *
   */
  it('Path Without Locale and Invalid Cookie Uses Default Locale for Rewrite', async () => {
    // Setup
    const request = mockRequest('https://example.com/products/123', 'es');

    // Execute
    await handler(request, {} as NextFetchEvent, mockResponse);

    // assert rewrite falls back to the default locale, ignoring the invalid cookie
    expect(mockRewrite).toHaveBeenCalledTimes(1);
    expect(mockRewrite).toHaveBeenCalledWith(
      new URL('https://example.com/en/products/123'), // Prepends 'en'
    );

    // Should NOT redirect, SHOULD call next
    expect(mockRedirect).not.toHaveBeenCalled();
    expect(mockNext).toHaveBeenCalledTimes(1);
  });

  /**
   * Test Case: Path With Invalid Locale Are Treated as Path Without Locale
   *
   * This test verifies that when the URL contains an invalid locale prefix,
   * the proxy treats it as if there is no locale prefix and uses the cookie
   * locale (if valid) or default locale for the rewrite.
   *
   * Example: If the URL is '/es/products/123' (where 'es' is invalid) and the cookie locale is 'fr',
   * the proxy should rewrite the internal path to '/fr/es/products/123'.
   *
   */
  it('Path With Invalid Locale Are Treated as Path Without Locale', async () => {
    // Setup
    const request = mockRequest('https://example.com/es/products/123', 'fr');

    // Execute
    await handler(request, {} as NextFetchEvent, mockResponse);

    // assert rewrite is called with the default locale and original path prefixed
    expect(mockRewrite).toHaveBeenCalledTimes(1);
    expect(mockRewrite).toHaveBeenCalledWith(new URL('https://example.com/en/es/products/123'));

    // Should NOT redirect, SHOULD call next
    expect(mockRedirect).not.toHaveBeenCalled();
    expect(mockNext).toHaveBeenCalledTimes(1);
  });

  /**
   * Test Case: Path With Invalid Locale and Invalid Cookie Uses Default Locale for Rewrite
   *
   * This test verifies that when the URL contains an invalid locale prefix
   * and the cookie also contains an invalid locale, the proxy correctly
   * uses the default locale to rewrite the internal path.
   *
   * Example: If the URL is '/es/products/123' (where 'es' is invalid) and the cookie locale is 'it'
   * (also invalid), the proxy should rewrite the internal path to '/en/es/products/123' assuming
   * 'en' is the default locale.
   *
   */
  it('Path With Invalid Locale and Invalid Cookie Uses Default Locale for Rewrite', async () => {
    // Setup
    const request = mockRequest('https://example.com/es/products/123', 'it'); // 'it' is invalid

    // Execute
    await handler(request, {} as NextFetchEvent, mockResponse);

    // assert rewrite falls back to the default locale, ignoring the invalid cookie ('it')
    expect(mockRewrite).toHaveBeenCalledTimes(1);
    expect(mockRewrite).toHaveBeenCalledWith(new URL('https://example.com/en/es/products/123'));

    // Should NOT redirect, SHOULD call next
    expect(mockRedirect).not.toHaveBeenCalled();
    expect(mockNext).toHaveBeenCalledTimes(1);
  });
  /**
   * The router sends a prefetch the same way as a soft navigation, so none of its requests may
   * write the cookie: a German page that merely shows a link to an English one would otherwise
   * switch every later prefix-less page to English.
   */
  describe('requests of the router', () => {
    const routerHeaders = { 'x-deployment-id': 'build-1' };

    it('are redirected away from the default locale prefix', async () => {
      // the address without the prefix is in the default locale whatever the cookie says
      mockedGetLocaleFromUrl.mockReturnValue('en');
      const request = mockRequest('https://example.com/en/products/123', 'fr', routerHeaders);

      await handler(request, {} as NextFetchEvent, mockResponse);

      expect(mockRedirect).toHaveBeenCalledWith(new URL('https://example.com/products/123'));
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('are not sent from the homepage to the locale of the cookie', async () => {
      // a link to `/` on a page names the default locale's homepage
      const request = mockRequest('https://example.com/', 'fr', routerHeaders);

      await handler(request, {} as NextFetchEvent, mockResponse);

      expect(mockRedirect).not.toHaveBeenCalled();
      expect(mockRewrite).toHaveBeenCalledWith(new URL('https://example.com/en'));
    });
  });

  it.each([
    ['https://example.com/en/products/', 'https://example.com/products'],
    ['https://example.com//en/products', 'https://example.com/products'],
  ])('The default locale prefix of %s is dropped to %s', async (from, to) => {
    mockedGetLocaleFromUrl.mockReturnValue('en');

    await handler(mockRequest(from), {} as NextFetchEvent, mockResponse);

    expect(mockRedirect).toHaveBeenCalledWith(new URL(to));
  });

  /**
   * Without the prefix, the homepage and the app's screens follow the cookie, so dropping it
   * would lose the language the address asks for, such as the CMS preview of a German screen
   * for an editor who reads French.
   */
  it.each([
    ['https://example.com/en', 'https://example.com/en'],
    ['https://example.com/en/', 'https://example.com/en'],
    [
      'https://example.com/en/app/dashboard-preview?preview=true',
      'https://example.com/en/app/dashboard-preview?preview=true',
    ],
    ['https://example.com/en//app/settings', 'https://example.com/en/app/settings'],
  ])('%s is served in the default locale whatever the cookie', async (from, to) => {
    mockedGetLocaleFromUrl.mockReturnValue('en');

    await handler(mockRequest(from, 'fr'), {} as NextFetchEvent, mockResponse);

    expect(mockRedirect).not.toHaveBeenCalled();
    expect(mockRewrite).toHaveBeenCalledWith(new URL(to));
    expect(mockCookieSet).not.toHaveBeenCalled();
  });

  it('Keeps the cookies set before it on a redirect, such as a rotated session token', async () => {
    mockedGetLocaleFromUrl.mockReturnValue('en');
    const request = mockRequest('https://example.com/en/products/123', 'fr');
    const response = { headers: new Headers() } as unknown as NextResponse;
    response.headers.append('set-cookie', 'session-token=rotated; Path=/; HttpOnly');

    const redirect = (await handler(request, {} as NextFetchEvent, response)) as NextResponse;

    expect(redirect.headers.getSetCookie()).toEqual(['session-token=rotated; Path=/; HttpOnly']);
  });

  /**
   * The service worker downloads pages for offline use in the background, among them `/` and
   * `/~offline`, and marks them. `/` is stored as the German homepage, the reader's own is
   * downloaded under its own address.
   */
  describe('pages downloaded for offline use', () => {
    const downloadHeaders = { 'sec-fetch-mode': 'same-origin', 'x-offline-download': '1' };

    it('get the homepage itself instead of a redirect', async () => {
      const request = mockRequest('https://example.com/', 'fr', downloadHeaders);

      await handler(request, {} as NextFetchEvent, mockResponse);

      expect(mockRedirect).not.toHaveBeenCalled();
      expect(mockRewrite).toHaveBeenCalledWith(new URL('https://example.com/en'));
    });

    it('get the offline page in the locale of the cookie', async () => {
      const request = mockRequest('https://example.com/~offline', 'fr', downloadHeaders);

      await handler(request, {} as NextFetchEvent, mockResponse);

      expect(mockRewrite).toHaveBeenCalledWith(new URL('https://example.com/fr/~offline'));
    });
  });

  /**
   * A page load the service worker forwards, in app mode and always in Firefox, arrives as
   * `same-origin` rather than `navigate`. It is still the reader opening the homepage.
   */
  it('The homepage redirects a page load the service worker forwards', async () => {
    const request = mockRequest('https://example.com/', 'fr', { 'sec-fetch-mode': 'same-origin' });

    await handler(request, {} as NextFetchEvent, mockResponse);

    expect(mockRedirect).toHaveBeenCalledWith(new URL('https://example.com/fr'));
  });

  describe('a browser without a locale cookie', () => {
    it('gets the language of the first page it opens', async () => {
      mockedGetLocaleFromUrl.mockReturnValue('fr');
      const request = mockRequest('https://example.com/fr/products/123');

      await handler(request, {} as NextFetchEvent, mockResponse);

      expect(mockCookieSet).toHaveBeenCalledWith('NEXT_LOCALE', 'fr', {});
    });

    it('gets the default locale for a page without a prefix', async () => {
      const request = mockRequest('https://example.com/products/123', 'es');

      await handler(request, {} as NextFetchEvent, mockResponse);

      expect(mockCookieSet).toHaveBeenCalledWith('NEXT_LOCALE', 'en', {});
    });

    it.each([
      ['a prefetch of the router', { 'x-deployment-id': 'build-1' }],
      ['the offline download', { 'x-offline-download': '1' }],
    ])('gets none from %s', async (_name, headers) => {
      mockedGetLocaleFromUrl.mockReturnValue('fr');
      const request = mockRequest('https://example.com/fr/products/123', undefined, headers);

      await handler(request, {} as NextFetchEvent, mockResponse);

      expect(mockCookieSet).not.toHaveBeenCalled();
    });
  });

  /**
   * The cookie keeps a language the reader chose, in a language switcher or the onboarding, and
   * those write it in the browser. Opening a page is no such choice: a German link on a poster
   * would otherwise switch a French participant's app to German.
   */
  it.each([
    ['a page in another locale', 'https://example.com/fr/products/123', 'fr'],
    ['the default locale prefix', 'https://example.com/en/products/123', 'en'],
    ['a page without a prefix', 'https://example.com/products/123', undefined],
    ['an app screen', 'https://example.com/app/schedule', undefined],
  ])('A page load of %s leaves the cookie alone', async (_name, url, urlLocale) => {
    mockedGetLocaleFromUrl.mockReturnValue(urlLocale);
    const request = mockRequest(url, 'de', { 'sec-fetch-mode': 'navigate' });

    await handler(request, {} as NextFetchEvent, mockResponse);

    expect(mockCookieSet).not.toHaveBeenCalled();
  });
});

describe('LOCALE_LESS_SECTIONS', () => {
  /** The first path segments the folders below `[locale]/[design]` serve, route groups opened. */
  const routeSegments = (directory: string): string[] =>
    readdirSync(directory, { withFileTypes: true })
      // a slot like `@modal` mirrors routes that exist anyway; `[[...slugs]]` holds the CMS pages
      .filter(
        (entry) =>
          entry.isDirectory() && !entry.name.startsWith('[') && !entry.name.startsWith('@'),
      )
      .flatMap((entry) =>
        entry.name.startsWith('(') ? routeSegments(path.join(directory, entry.name)) : [entry.name],
      );

  it('names every route below the locale and the design other than the CMS pages', () => {
    const routes = routeSegments(path.join(process.cwd(), 'src/app/(frontend)/[locale]/[design]'));

    expect(routes.length).toBeGreaterThan(0);
    expect([...LOCALE_LESS_SECTIONS].sort()).toEqual([...new Set(routes)].sort());
  });
});
