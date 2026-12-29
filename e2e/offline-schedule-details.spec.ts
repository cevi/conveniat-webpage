import type { Locator, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import {
  cutTrpc,
  downloadOfflinePages,
  mockAppBackend,
  NATIVE_APP_USER_AGENT,
  scheduleEntry,
  waitForPersisted,
  waitForServiceWorker,
} from './fixtures/offline-app-data';
import { signIn } from './fixtures/sign-in';

test.use({ userAgent: NATIVE_APP_USER_AGENT });

/** The block's row in the list; on a wide screen the open block's page shows its title as well. */
const scheduleListEntry = (page: Page): Locator =>
  page.getByRole('link', { name: scheduleEntry.title });

test.describe('Offline Schedule Details', () => {
  test.beforeEach(async ({ context }) => {
    await signIn(context);
    await mockAppBackend(context);
  });

  test('should load schedule page instantly offline and open schedule details when entry is clicked', async ({
    page,
    context,
  }) => {
    await page.goto('/app/schedule');
    await waitForServiceWorker(page);
    // once more with the worker in control, which keeps the page for offline use
    await page.goto('/app/schedule');
    await expect(scheduleListEntry(page)).toBeVisible();
    await page.goto('/app/dashboard');
    await waitForPersisted(page, 'schedule.getScheduleEntries');

    await context.setOffline(true);
    await cutTrpc(context);

    const startTime = Date.now();
    await page.goto('/app/schedule');
    await expect(scheduleListEntry(page)).toBeVisible();
    // from the device's copies, not after a network timeout
    expect(Date.now() - startTime).toBeLessThan(2500);

    await scheduleListEntry(page).click();

    await expect(page.getByRole('heading', { level: 1, name: scheduleEntry.title })).toBeVisible();
    expect(new URL(page.url()).searchParams.get('id')).toBe(scheduleEntry.id);
  });

  test('should render schedule detail page when directly navigating offline after downloading content during onboarding', async ({
    page,
    context,
  }) => {
    // what the onboarding's download leaves on the device: the programme in the query cache and
    // the app's pages in the worker's; the block's own page was never opened
    await page.goto('/app/dashboard');
    await waitForServiceWorker(page);
    await waitForPersisted(page, 'schedule.getScheduleEntries');
    await downloadOfflinePages(page);

    await context.setOffline(true);
    await cutTrpc(context);

    await page.goto(`/app/schedule/${scheduleEntry.id}`);

    await expect(page.getByRole('heading', { level: 1, name: scheduleEntry.title })).toBeVisible();
  });

  test('should open the list offline when only the page of a block was saved', async ({
    page,
    context,
  }) => {
    await page.goto('/app/dashboard');
    await waitForServiceWorker(page);
    await page.goto(`/app/schedule?id=${scheduleEntry.id}`);
    await expect(page.getByRole('heading', { level: 1, name: scheduleEntry.title })).toBeVisible();
    await page.goto('/app/dashboard');
    await waitForPersisted(page, 'schedule.getScheduleEntries');
    const savedPages = await page.evaluate(async () => {
      const pages = await caches.open('pages-cache-v1');
      // the app saves the list by itself; here its save has failed
      await pages.delete('/app/schedule');
      await caches.delete('next-rsc-cache-v1');
      const saved = await pages.keys();
      return saved.map(({ url }) => new URL(url)).map(({ pathname, search }) => pathname + search);
    });
    expect(savedPages).toContain(`/app/schedule?id=${scheduleEntry.id}`);
    expect(savedPages).not.toContain('/app/schedule');

    await context.setOffline(true);
    await cutTrpc(context);

    // hydrating the list from the page of the block once froze the app
    await page.goto('/app/schedule');
    await expect(scheduleListEntry(page)).toBeVisible();
    await scheduleListEntry(page).click();
    await expect(page.getByRole('heading', { level: 1, name: scheduleEntry.title })).toBeVisible();
  });
});
