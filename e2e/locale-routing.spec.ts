import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { signIn } from './fixtures/sign-in';

/**
 * The address decides the language a page is shown in.
 *
 * `/fr/...` and `/en/...` are French and English, an address without a prefix is German, and
 * `/de/...` redirects to the address without it. The locale cookie keeps the language the reader
 * chose for the app's screens, whose addresses name none, and for the homepage a returning reader
 * types. See `src/proxy/i18n-proxy.ts`.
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
 * What the router sends for a link that scrolls into view. Its headers are the ones the proxy
 * can see: Next.js removes `Next-Router-Prefetch` and `RSC` before the proxy runs, and the
 * deployment id of the build is what is left.
 */
const prefetchLikeTheRouter = async (page: Page, path: string): Promise<void> => {
  await page.evaluate(async (href) => {
    const deploymentId = document.documentElement.dataset['dplId'] ?? '';
    await fetch(`${href}?_rsc=prefetch`, {
      headers: { RSC: '1', 'Next-Router-Prefetch': '1', 'x-deployment-id': deploymentId },
    });
  }, path);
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

  test('a link with the German prefix leads to the address without it', async ({ page }) => {
    await load(page, '/en/about-us');
    await softNavigate(page, '/de/kontakt');

    await expect(page).toHaveURL('/kontakt');
    await expect.poll(() => pageLanguage(page)).toBe('de');
  });

  test('opening an address with the German prefix drops it and remembers German', async ({
    page,
    context,
  }) => {
    await load(page, '/en/about-us');
    await load(page, '/de/ueber-uns');

    await expect(page).toHaveURL('/ueber-uns');
    expect(await pageLanguage(page)).toBe('de');
    expect(await cookieLanguage(context)).toBe('de');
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
    const german = await context.newPage();
    await load(german, '/ueber-uns');
    const french = await context.newPage();
    await load(french, '/fr/a-propos-de-nous');

    await softNavigate(german, '/faq');
    await expect(german).toHaveURL('/faq');
    await expect.poll(() => pageLanguage(german)).toBe('de');

    await german.reload();
    expect(await pageLanguage(german)).toBe('de');
  });
});

test.describe('the app follows the language the reader chose', () => {
  test('an app screen opened by a French reader is French', async ({ page, context }) => {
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

test.describe('offline', () => {
  test.use({ serviceWorkers: 'allow' });

  test('a page the service worker kept shows the language of its address', async ({
    page,
    context,
  }) => {
    await load(page, '/fr/a-propos-de-nous');
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await load(page, '/faq');
    await load(page, '/de/kontakt');

    await context.setOffline(true);
    await page.goto('/faq');
    expect(await pageLanguage(page)).toBe('de');
    await context.setOffline(false);
  });
});
