import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import {
  cutTrpc,
  mockAppBackend,
  NATIVE_APP_USER_AGENT,
  scheduleEntry,
  waitForPersisted,
  waitForServiceWorker,
} from './fixtures/offline-app-data';
import { signIn } from './fixtures/sign-in';

test.use({ userAgent: NATIVE_APP_USER_AGENT });

const programmeTab = (page: Page): ReturnType<Page['locator']> =>
  page.locator('a[href$="/app/schedule"]').first();

/**
 * Gives the app the time to keep the programme by itself. Whether it did is not checked here: the
 * offline start that follows shows it.
 */
const waitForSavedProgramme = async (page: Page): Promise<void> => {
  const isSaved = (): Promise<boolean> =>
    page.evaluate(async () => {
      const status = await caches.open('offline-status-cache-v1');
      return (await status.match('/programme-saved')) !== undefined;
    });
  for (let attempt = 0; attempt < 20 && !(await isSaved()); attempt++) {
    await page.waitForTimeout(500);
  }
};

const isDownloadDone = (page: Page): Promise<boolean> =>
  page.evaluate(async () => {
    const status = await caches.open('offline-status-cache-v1');
    return (await status.match('/offline-enabled')) !== undefined;
  });

/** Starts the app with a network and closes it again. Nobody accepts the offline download. */
const useAppOnline = async (
  context: BrowserContext,
  { opensProgramme }: { opensProgramme: boolean },
): Promise<void> => {
  const page = await context.newPage();
  await page.goto('/app/dashboard');
  await waitForServiceWorker(page);
  // once more with the worker in control, as on every start after the first
  await page.goto('/app/dashboard');
  await waitForPersisted(page, 'schedule.getScheduleEntries');
  if (opensProgramme) {
    // the router has loaded the tab ahead by now, so its answer to the tap leaves that part out
    await page.waitForLoadState('networkidle');
    await programmeTab(page).click();
    await expect(page.getByRole('link', { name: scheduleEntry.title })).toBeVisible();
  }
  await waitForSavedProgramme(page);
  // or the app would no longer offer the download, which also brings the map
  expect(await isDownloadDone(page)).toBe(false);
  await page.close();
};

const startOffline = async (context: BrowserContext): Promise<Page> => {
  await context.setOffline(true);
  await cutTrpc(context);
  const page = await context.newPage();
  await page.goto('/app/dashboard');
  return page;
};

const readProgramme = async (page: Page): Promise<void> => {
  // Home shows the entry as well
  await page.waitForURL((url) => url.pathname === '/app/schedule');
  const entry = page.getByRole('link', { name: scheduleEntry.title });
  await expect(entry).toBeVisible();
  await entry.click();
  await expect(page.getByRole('heading', { level: 1, name: scheduleEntry.title })).toBeVisible();
};

test.describe('Programme offline without the offline download', () => {
  test.beforeEach(async ({ context }) => {
    await signIn(context);
    await mockAppBackend(context);
  });

  for (const opensProgramme of [true, false]) {
    test(`opens from the tab after a restart without network, ${
      opensProgramme ? 'opened before' : 'never opened before'
    }`, async ({ context }) => {
      await useAppOnline(context, { opensProgramme });

      const page = await startOffline(context);
      await programmeTab(page).click();

      await readProgramme(page);
    });
  }

  test('still opens after a release, before the app saved the page of the new build', async ({
    context,
  }) => {
    await useAppOnline(context, { opensProgramme: true });
    // what the next worker does when it takes over: the files of this build leave the precache
    const page = await context.newPage();
    await page.goto('/~offline');
    await page.evaluate(async () => {
      for (const name of await caches.keys()) {
        if (/precache|static|^next-/.test(name)) await caches.delete(name);
      }
    });
    await page.close();

    const offlinePage = await startOffline(context);
    await offlinePage.goto('/app/schedule');

    await readProgramme(offlinePage);
  });
});
