import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import {
  cutTrpc,
  downloadOfflinePages,
  mockAppBackend,
  nameOfPageCache,
  NATIVE_APP_USER_AGENT,
  readPersisted,
  scheduleEntry,
  trpcAnswer,
  waitForSavedPages,
  waitForServiceWorker,
} from './fixtures/offline-app-data';
import { signIn } from './fixtures/sign-in';

test.use({ userAgent: NATIVE_APP_USER_AGENT, viewport: { width: 390, height: 844 } });

/** The block of the programme, as the server names it in each language. */
const titleIn = (locale: string): string => `${scheduleEntry.title} (${locale})`;

/** Serves the programme in the language of the cookie, like the server does. */
const serveProgrammeInLanguageOfCookie = async (context: BrowserContext): Promise<void> => {
  await context.unroute('**/api/trpc/**');
  await context.route('**/api/trpc/**', async (route) => {
    const cookies = await context.cookies();
    const locale = cookies.find(({ name }) => name === 'next-locale')?.value ?? 'de';
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: trpcAnswer(route.request().url()).replaceAll(scheduleEntry.title, titleIn(locale)),
    });
  });
};

/** The languages of the app's saved pages, and how many there are. */
const savedPages = async (page: Page): Promise<{ count: number; languages: string[] }> =>
  await page.evaluate(
    async (name) => {
      const cache = await caches.open(name);
      const saved = await cache.keys();
      const keys = saved.filter(({ url }) => new URL(url).pathname.startsWith('/app/'));
      const languages = new Set<string>();
      for (const key of keys) {
        const response = await cache.match(key, { ignoreVary: true });
        const html = (await response?.text()) ?? '';
        languages.add(/<html[^>]*\slang="([^"]*)"/.exec(html)?.[1] ?? 'none');
      }
      return { count: keys.length, languages: [...languages] };
    },
    await nameOfPageCache(page),
  );

/** Chooses a language with the switcher on the app's settings screen, which loads the page again. */
const chooseLanguage = async (page: Page, language: string): Promise<void> => {
  const reloaded = page.waitForEvent('load');
  await page.locator(`button[lang="${language}"]:visible`).click();
  await reloaded;
};

/** Closes the app and opens the programme without a connection. */
const openProgrammeOffline = async (page: Page, context: BrowserContext): Promise<Page> => {
  await context.setOffline(true);
  await cutTrpc(context);
  const nextStart = await context.newPage();
  await page.close();
  await nextStart.goto('/app/schedule');
  return nextStart;
};

test.describe('switching the language of the app', () => {
  // a whole offline download, twice
  test.setTimeout(120_000);

  test.beforeEach(async ({ context, baseURL }) => {
    await signIn(context);
    await mockAppBackend(context);
    await serveProgrammeInLanguageOfCookie(context);
    await context.addCookies([
      { name: 'next-locale', value: 'de', url: baseURL ?? 'http://localhost:3000' },
    ]);
  });

  test('brings the offline download into the new language', async ({ page, context }) => {
    await page.goto('/app/dashboard');
    await waitForServiceWorker(page);
    await downloadOfflinePages(page);
    await page.goto('/app/settings');
    const downloaded = await savedPages(page);
    expect(downloaded.languages).toEqual(['de']);

    await chooseLanguage(page, 'fr');
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    await expect
      .poll(async () => await savedPages(page), { timeout: 60_000 })
      .toMatchObject({ languages: ['fr'] });
    const translated = await savedPages(page);
    expect(translated.count).toBeGreaterThanOrEqual(downloaded.count);
    await expect
      .poll(
        async () => {
          const records = await readPersisted(page);
          return records.join('');
        },
        { timeout: 30_000 },
      )
      .toContain(titleIn('fr'));

    const offline = await openProgrammeOffline(page, context);
    await expect(offline.locator('html')).toHaveAttribute('lang', 'fr');
    await expect(offline.getByRole('link', { name: titleIn('fr') })).toBeVisible();

    // a link gets the payload, not the page: the settings were open during the switch, so their
    // page came back in French on its own
    await offline.evaluate(() => {
      const { next } = globalThis as unknown as {
        next: { router: { push: (url: string) => void } };
      };
      next.router.push('/app/settings');
    });
    await expect(offline.getByText('Langue', { exact: true })).toBeVisible();
  });

  test('downloads nothing for a reader without the offline download', async ({ page }) => {
    await page.goto('/app/schedule');
    await waitForServiceWorker(page);
    await page.goto('/app/schedule');
    await page.goto('/app/settings');
    // the app keeps a few pages by itself; none may be added after that
    await waitForSavedPages(page);
    const before = await savedPages(page);

    await chooseLanguage(page, 'fr');
    await expect
      .poll(async () => await savedPages(page), { timeout: 30_000 })
      .toEqual({ count: before.count, languages: ['fr'] });
    const isDownloaded = await page.evaluate(async () => {
      const status = await caches.open('offline-status-cache-v1');
      const flag = await status.match('/offline-enabled');
      return flag !== undefined;
    });
    expect(isDownloaded).toBe(false);
  });

  test('without a connection takes effect once it is back', async ({ page, context }) => {
    await page.goto('/app/dashboard');
    await waitForServiceWorker(page);
    await downloadOfflinePages(page);
    await page.goto('/app/settings');

    await context.setOffline(true);
    await chooseLanguage(page, 'fr');
    // the saved page under its own address, still readable in the old language
    await expect(page).toHaveURL('/app/settings');
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');

    await context.setOffline(false);
    await expect
      .poll(async () => await savedPages(page), { timeout: 60_000 })
      .toMatchObject({ languages: ['fr'] });
    await page.getByRole('link', { name: 'Programm' }).last().click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  });
});
