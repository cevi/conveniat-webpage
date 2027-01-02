import type { BrowserContext } from '@playwright/test';
import { expect, test } from '@playwright/test';

import {
  cutTrpc,
  emergencyCard,
  mockAppBackend,
  nameOfPageCache,
  NATIVE_APP_USER_AGENT,
  waitForPersisted,
  waitForSavedPages,
  waitForServiceWorker,
} from './fixtures/offline-app-data';
import { signIn } from './fixtures/sign-in';
import { startSlowServer } from './fixtures/slow-server';

test.use({ userAgent: NATIVE_APP_USER_AGENT, viewport: { width: 390, height: 844 } });

const OPERATIONS_CENTRE = '+41 44 123 45 67';
/** What the icon of the installed app opens. */
const START = '/entrypoint?app-mode=true';

/** The first start of the app, up to Home. Nobody takes the download or opens Notfall. */
const skipDownload = async (context: BrowserContext): Promise<void> => {
  const page = await context.newPage();
  await page.goto(START);
  await page.getByRole('button', { name: 'Ohne Push weiter' }).click();
  await page.getByRole('button', { name: 'Ohne Nummer weiter' }).click();
  // before that the worker does not run, and the next start would ask again
  await expect(page.getByRole('button', { name: 'Herunterladen' })).toBeEnabled({
    timeout: 30_000,
  });
  await page.getByRole('button', { name: 'Nicht jetzt' }).click();
  await page.waitForURL('**/app/dashboard');
  await waitForServiceWorker(page);
  await waitForPersisted(page, 'emergency.getAlertSettings', 'emergency.getEmergencyCards');
  await waitForSavedPages(page);
  await page.close();
};

test.describe('Notfall offline without the offline download', () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await context.addCookies([
      { name: 'conveniat-analytics-consent', value: 'denied', url: baseURL ?? '' },
      { name: 'next-locale', value: 'de', url: baseURL ?? '' },
    ]);
    await signIn(context);
    await mockAppBackend(context, {
      'emergency.getAlertSettings': {
        id: 'alert-settings',
        emergencyPhoneNumber: OPERATIONS_CENTRE,
      },
    });
    await skipDownload(context);
    await context.setOffline(true);
    await cutTrpc(context);
  });

  test('the first restart opens Home, and Notfall shows the numbers and cards', async ({
    context,
  }) => {
    const page = await context.newPage();
    await page.goto(START);
    await page.waitForURL('**/app/dashboard');
    await page.locator('a[href$="/app/emergency"]').first().click();

    await page.waitForURL('**/app/emergency');
    const number = page.getByRole('link', { name: `Einsatzzentrale, ${OPERATIONS_CENTRE}` });
    await expect(number).toBeVisible();
    await expect(number).toHaveAttribute('href', 'tel:+41441234567');
    await expect(page.getByText(emergencyCard.title)).toBeVisible();

    await page.getByRole('link', { name: /Alarm üben/ }).click();
    await expect(page.getByRole('slider', { name: 'Alarm üben' })).toBeVisible();

    // straight from the address as well
    await page.goto('/app/emergency');
    await expect(number).toBeVisible();
  });

  test('a page that is not on the phone offers the same number and the way to Home', async ({
    context,
  }) => {
    const page = await context.newPage();
    await page.goto('/app/settings');

    await expect(page.getByRole('heading', { name: 'Du bist offline' })).toBeVisible();
    await expect(
      page.getByRole('link', { name: `Einsatzzentrale, ${OPERATIONS_CENTRE}` }),
    ).toHaveAttribute('href', 'tel:+41441234567');
    await page.getByRole('link', { name: 'Home', exact: true }).click();
    await page.waitForURL('**/app/dashboard');
    await expect(page.getByRole('link', { name: 'Ganzes Programm' })).toBeVisible();
  });

  test('a phone without the offline page of the app still offers a call', async ({ context }) => {
    const page = await context.newPage();
    await page.goto('/app/emergency');
    await page.evaluate(
      async (name) => {
        const pages = await caches.open(name);
        await pages.delete('/~offline?app-mode=true');
      },
      await nameOfPageCache(page),
    );
    await page.goto('/app/settings');

    // the number of the build, or 112 in a build without one
    await expect(
      page.getByRole('link', { name: /^(Einsatzzentrale|Notruf 112) anrufen/ }),
    ).toHaveAttribute('href', /^tel:(\+\d{11}|112)$/);
    await page.getByRole('link', { name: 'Zu Home' }).click();
    await page.waitForURL('**/app/dashboard');
    await expect(page.getByRole('link', { name: 'Ganzes Programm' })).toBeVisible();
  });
});

test('Home is there offline when the first start showed it before the worker ran', async ({
  context,
  baseURL,
}) => {
  const server = await startSlowServer(baseURL ?? '');
  try {
    server.workerDelayMs = 3000;
    await context.addCookies([{ name: 'next-locale', value: 'de', url: server.url }]);
    const page = await context.newPage();
    await page.goto(`${server.url}/app/dashboard`);
    await waitForServiceWorker(page);
    await waitForSavedPages(page);

    await context.setOffline(true);
    await page.goto(`${server.url}/app/settings`);
    await page.getByRole('link', { name: 'Home', exact: true }).click();

    await page.waitForURL('**/app/dashboard');
    await expect(page.getByRole('link', { name: 'Ganzes Programm' })).toBeVisible();
  } finally {
    server.close();
  }
});

test('Notfall offers the alarm the whole time on a network that takes 4 s per answer', async ({
  context,
  baseURL,
}) => {
  test.slow();
  const server = await startSlowServer(baseURL ?? '');
  try {
    await context.addCookies([{ name: 'next-locale', value: 'de', url: server.url }]);
    const page = await context.newPage();
    await page.goto(`${server.url}/app/emergency`);
    await waitForServiceWorker(page);
    await waitForSavedPages(page);

    server.delayMs = 4000;
    await page.goto(`${server.url}/app/emergency`);
    await expect(page.getByRole('slider', { name: 'Alarmieren' })).toBeVisible();
    const offlineTexts = await page.evaluate(async () => {
      const seen = new Set<string>();
      const look = (): void => {
        for (const status of document.querySelectorAll('[role="status"]')) {
          if (/offline|Kein Netz/.test(status.textContent)) seen.add(status.textContent);
        }
      };
      look();
      const observer = new MutationObserver(look);
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
      await new Promise((resolve) => setTimeout(resolve, 20_000));
      observer.disconnect();
      return [...seen];
    });

    expect(offlineTexts).toEqual([]);
    await expect(page.getByRole('slider', { name: 'Alarmieren' })).toBeVisible();
  } finally {
    server.close();
  }
});
