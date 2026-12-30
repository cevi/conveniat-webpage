import type { Locator, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import { NATIVE_APP_USER_AGENT, waitForServiceWorker } from './fixtures/offline-app-data';
import { startSlowServer } from './fixtures/slow-server';

test.use({ userAgent: NATIVE_APP_USER_AGENT, viewport: { width: 390, height: 844 } });

/** How long the worker takes to start here. On a phone at 1.5 Mbit/s it took 35 s. */
const WORKER_START_MS = 8000;

const button = (page: Page, name: string): Locator => page.getByRole('button', { name });

/** Opens the app like its icon does. */
const startApp = async (page: Page, serverUrl: string): Promise<void> => {
  await page.goto(`${serverUrl}/entrypoint?app-mode=true`);
};

/**
 * On the first start the service worker downloads the app shell before it runs, and only then can
 * it save anything. On a slow connection the user is at the download step long before that.
 */
test('the download is offered once the worker runs, and until it was answered', async ({
  context,
  baseURL,
}) => {
  test.setTimeout(90_000);
  const server = await startSlowServer(baseURL ?? '');
  try {
    server.workerDelayMs = WORKER_START_MS;
    await context.addCookies([
      { name: 'conveniat-analytics-consent', value: 'denied', url: server.url },
      { name: 'next-locale', value: 'de', url: server.url },
    ]);
    const page = await context.newPage();

    await startApp(page, server.url);
    await button(page, 'Ohne Push weiter').click();
    await button(page, 'Ohne Nummer weiter').click();
    await expect(button(page, 'Wird vorbereitet...')).toBeVisible();
    // the step waits as long as the worker takes, then offers the download
    await expect(button(page, 'Herunterladen')).toBeEnabled({ timeout: WORKER_START_MS + 10_000 });

    // the same first start for somebody who goes on before the worker runs
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      await registration?.unregister();
    });
    await startApp(page, server.url);
    await expect(button(page, 'Wird vorbereitet...')).toBeVisible();
    await button(page, 'Nicht jetzt').click();
    await page.waitForURL('**/app/dashboard');
    await waitForServiceWorker(page);

    // that was no answer, so the next start asks
    await startApp(page, server.url);
    await expect(button(page, 'Herunterladen')).toBeEnabled({ timeout: 10_000 });
    await button(page, 'Nicht jetzt').click();
    await page.waitForURL('**/app/dashboard');

    // this one was, so the app opens right away from now on
    await startApp(page, server.url);
    await page.waitForURL('**/app/dashboard');
  } finally {
    server.close();
  }
});
