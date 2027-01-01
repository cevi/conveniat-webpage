import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { signIn } from './fixtures/sign-in';

/**
 * The address decides the language a page is shown in.
 *
 * `/fr/...` and `/en/...` are French and English, an address without a prefix is German, and
 * `/de/...` redirects to the address without it, except for the homepage and the app's screens,
 * which it shows in German. The locale cookie keeps the language the reader
 * chose for the app's screens, whose addresses name none, and for the homepage a returning reader
 * types. Only a language switcher or the onboarding changes it; a browser without one takes the
 * language of its first page. See `src/proxy/i18n-proxy.ts`.
 *
 * The seeded stack has three pages in all three languages: `kontakt`/`contact`/`contact`,
 * `ueber-uns`/`about-us`/`a-propos-de-nous` and `faq`, which has the same slug in every language.
 *
 * Runs against a production build, see instant-nav.rig.md: `next dev` does not prefetch, and
 * the router identifies itself to the proxy only with the deployment id of a build.
 */

test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });

/** The language the page is rendered in, as the root layout declares it. */
const pageLanguage = async (page: Page): Promise<string | null> =>
  await page.locator('html').getAttribute('lang');

/** The language the locale cookie holds for this browser. */
const cookieLanguage = async (context: BrowserContext): Promise<string | undefined> => {
  const cookies = await context.cookies();
  return cookies.find((cookie) => cookie.name === 'next-locale')?.value;
};

/** Opens a page from scratch, the way a typed address, a bookmark or a reload does. */
const load = async (page: Page, path: string): Promise<void> => {
  await page.goto(path);
  // the app's screens keep a connection open, so the network never goes idle on them
  await page.waitForFunction(() => 'next' in globalThis);
};

/** What a `<Link>` click runs: a navigation of the router, without a page load. */
const softNavigate = async (page: Page, path: string): Promise<void> => {
  await page.evaluate((href) => {
    (
      globalThis as unknown as { next: { router: { push: (href: string) => void } } }
    ).next.router.push(href);
  }, path);
};

/**
 * What a `<Link>` that scrolls into view runs: a prefetch of the router. It must reach the
 * server and be answered, or the test proves nothing: a request the proxy chain turns away
 * early, such as one with a wrong deployment id, never reaches the i18n proxy.
 */
const prefetchLikeTheRouter = async (page: Page, path: string): Promise<void> => {
  const answered = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === path &&
      response.request().headers()['next-router-prefetch'] !== undefined,
  );
  await page.evaluate((href) => {
    (
      globalThis as unknown as { next: { router: { prefetch: (href: string) => void } } }
    ).next.router.prefetch(href);
  }, path);
  const response = await answered;
  expect(response.status()).toBe(200);
};

/** The heading the reader sees; pages the router keeps mounted for back navigation are hidden. */
const visibleHeading = async (page: Page): Promise<string> =>
  ((await page.locator('h1:visible').first().textContent()) ?? '').trim();

/** Chooses a language with the switcher on the app's settings screen, and waits for it. */
const chooseInSettings = async (page: Page, language: string): Promise<void> => {
  // `:visible`: while the screen streams in, a hidden copy of it can sit in the page
  await page.locator(`button[lang="${language}"]:visible`).click();
  await expect.poll(() => pageLanguage(page)).toBe(language);
};

/** Opens a page and waits until the service worker controls it. */
const loadControlled = async (page: Page, path: string): Promise<void> => {
  await load(page, path);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
};

test.describe('the address decides the language', () => {
  test('a link to another language that only scrolls into view changes nothing', async ({
    page,
    context,
  }) => {
    await load(page, '/ueber-uns');
    await prefetchLikeTheRouter(page, '/en/about-us');

    expect(await cookieLanguage(context)).toBe('de');
    await load(page, '/kontakt');
    expect(await pageLanguage(page)).toBe('de');
  });

  test('a page without a prefix is German, whatever language the reader chose', async ({
    page,
  }) => {
    await load(page, '/fr/a-propos-de-nous');
    await load(page, '/faq');

    await expect(page).toHaveURL('/faq');
    expect(await pageLanguage(page)).toBe('de');
  });

  test('a link without a prefix on an English page leads to German', async ({ page }) => {
    await load(page, '/ueber-uns');
    await softNavigate(page, '/en/about-us');
    await expect(page).toHaveURL('/en/about-us');
    await expect.poll(() => pageLanguage(page)).toBe('en');

    await softNavigate(page, '/kontakt');
    await expect(page).toHaveURL('/kontakt');
    await expect.poll(() => pageLanguage(page)).toBe('de');
  });

  test('a German address with the slug of the other languages leads to the German page', async ({
    page,
  }) => {
    // the language switch keeps the slug, and English and French share this one
    await load(page, '/en/contact');
    await load(page, '/contact');

    await expect(page).toHaveURL('/kontakt');
    expect(await pageLanguage(page)).toBe('de');
  });

  test('a link with the German prefix leads to the address without it', async ({ page }) => {
    await load(page, '/en/about-us');
    await softNavigate(page, '/de/kontakt');

    await expect(page).toHaveURL('/kontakt');
    await expect.poll(() => pageLanguage(page)).toBe('de');
  });

  test('opening an address with the German prefix drops it', async ({ page, context }) => {
    await load(page, '/en/about-us');
    await load(page, '/de/ueber-uns');

    await expect(page).toHaveURL('/ueber-uns');
    expect(await pageLanguage(page)).toBe('de');
    // following a link is no choice of a language
    expect(await cookieLanguage(context)).toBe('en');
  });

  test('the homepage brings a returning reader to their language', async ({ page }) => {
    await load(page, '/en/about-us');
    await load(page, '/');

    // the seeded English homepage has the slug `home`, so `/en` goes on to `/en/home`
    await expect(page).toHaveURL(/\/en(\/home)?$/);
    expect(await pageLanguage(page)).toBe('en');
  });

  test('a German page in a second tab stays German after the first tab switched to French', async ({
    context,
  }) => {
    await signIn(context);
    const german = await context.newPage();
    await load(german, '/ueber-uns');
    const french = await context.newPage();
    await load(french, '/app/settings');
    await chooseInSettings(french, 'fr');
    expect(await cookieLanguage(context)).toBe('fr');

    await softNavigate(german, '/faq');
    await expect(german).toHaveURL('/faq');
    await expect.poll(() => pageLanguage(german)).toBe('de');

    await german.reload();
    expect(await pageLanguage(german)).toBe('de');
  });
});

test.describe('the app follows the language the reader chose', () => {
  test('the first page a reader opens sets the language of the app', async ({ page, context }) => {
    await signIn(context);
    await load(page, '/fr/a-propos-de-nous');
    await load(page, '/app/dashboard');

    await expect(page).toHaveURL('/app/dashboard');
    expect(await pageLanguage(page)).toBe('fr');
  });

  test('a link from a French page into the app stays French', async ({ page, context }) => {
    await signIn(context);
    await load(page, '/fr/a-propos-de-nous');
    await softNavigate(page, '/app/dashboard');

    await expect(page).toHaveURL('/app/dashboard');
    await expect.poll(() => pageLanguage(page)).toBe('fr');
  });

  test('opening a page in another language leaves the app in the language it had', async ({
    page,
    context,
  }) => {
    await signIn(context);
    await load(page, '/ueber-uns');
    await load(page, '/en/about-us');
    await load(page, '/app/dashboard');

    expect(await pageLanguage(page)).toBe('de');
    expect(await cookieLanguage(context)).toBe('de');
  });

  test('choosing a language switches the app and the homepage', async ({ page, context }) => {
    await signIn(context);
    await load(page, '/ueber-uns');
    await load(page, '/app/settings');
    await chooseInSettings(page, 'fr');

    await expect(page).toHaveURL('/app/settings');
    expect(await cookieLanguage(context)).toBe('fr');
    await load(page, '/app/dashboard');
    expect(await pageLanguage(page)).toBe('fr');
    await load(page, '/');
    await expect(page).toHaveURL(/\/fr(\/[a-z-]+)?$/);
  });

  test('an English page only scrolled past does not turn the app English', async ({
    page,
    context,
  }) => {
    await signIn(context);
    await load(page, '/app/dashboard');
    await prefetchLikeTheRouter(page, '/en/about-us');

    await load(page, '/app/dashboard');
    expect(await pageLanguage(page)).toBe('de');
  });
});

test.describe('the login page follows the locale cookie', () => {
  for (const [language, button] of [
    ['de', 'Anmelden mit Cevi.DB'],
    ['fr', 'Connexion avec Cevi.DB'],
    ['en', 'Login with Cevi.DB'],
  ] as const) {
    test(`the server and the browser both render ${language}`, async ({
      page,
      context,
      baseURL,
    }) => {
      await context.addCookies([
        { name: 'next-locale', value: language, url: baseURL ?? 'http://localhost:3000' },
      ]);
      const pageErrors: string[] = [];
      page.on('pageerror', (error) => pageErrors.push(error.message));

      const response = await page.goto('/login');
      expect(await response?.text()).toContain(button);

      // hydrated: React has attached its props to the button
      await page.waitForFunction(() => {
        const element = document.querySelector('article button');
        return element && Object.keys(element).some((key) => key.startsWith('__reactProps$'));
      });
      await expect(page.getByRole('button', { name: button })).toBeVisible();
      expect(pageErrors).toEqual([]);
    });
  }
});

test.describe('with the service worker', () => {
  test.use({ serviceWorkers: 'allow' });

  test('a page kept for offline use shows the language of its address', async ({
    page,
    context,
  }) => {
    await loadControlled(page, '/faq');
    const germanHeading = await visibleHeading(page);
    await load(page, '/fr/faq');
    const frenchHeading = await visibleHeading(page);
    expect(frenchHeading).not.toBe(germanHeading);

    // a French reader opens the German address, then comes back to German
    await load(page, '/faq');
    await load(page, '/de/kontakt');

    await context.setOffline(true);
    await page.goto('/faq');
    await expect.poll(() => visibleHeading(page)).toBe(germanHeading);
    await context.setOffline(false);
  });

  test('a link with the German prefix leads to the address without it', async ({ page }) => {
    await loadControlled(page, '/en/about-us');
    await softNavigate(page, '/de/kontakt');

    await expect(page).toHaveURL('/kontakt');
    await expect.poll(() => pageLanguage(page)).toBe('de');
  });

  test('in app mode, choosing German brings the app back to German', async ({ page, context }) => {
    // the worker forwards an app's page loads as fetches, which the server cannot tell apart
    await signIn(context);
    await loadControlled(page, '/fr/a-propos-de-nous');
    await load(page, '/app/settings?app-mode=true');
    expect(await pageLanguage(page)).toBe('fr');

    await chooseInSettings(page, 'de');

    expect(new URL(page.url()).pathname).toBe('/app/settings');
    expect(await cookieLanguage(context)).toBe('de');
  });

  test('an app screen with the German prefix is German, whatever language the reader chose', async ({
    page,
    context,
  }) => {
    // the CMS previews the German app landing page at such an address
    await signIn(context);
    await load(page, '/fr/a-propos-de-nous');
    await load(page, '/de/app/dashboard');

    await expect(page).toHaveURL('/de/app/dashboard');
    expect(await pageLanguage(page)).toBe('de');
    expect(await cookieLanguage(context)).toBe('fr');
  });

  test('in app mode, opening the homepage brings the reader to their language', async ({
    page,
    context,
  }) => {
    await signIn(context);
    await loadControlled(page, '/fr/a-propos-de-nous');
    await load(page, '/app/dashboard?app-mode=true');
    await load(page, '/');

    await expect(page).toHaveURL(/\/fr(\/[a-z-]+)?$/);
  });
});
