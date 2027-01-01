import type { BrowserContext, Locator, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import {
  cutTrpc,
  downloadOfflinePages,
  mockAppBackend,
  nameOfPageCache,
  NATIVE_APP_USER_AGENT,
  scheduleEntry,
  waitForPersisted,
  waitForServiceWorker,
} from './fixtures/offline-app-data';
import { signIn } from './fixtures/sign-in';

import type { RouterOutputs } from '@/trpc/client';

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

  test('should say how old the programme is offline, also once the query cache has expired', async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/app/schedule');
    await waitForServiceWorker(page);
    await page.goto('/app/schedule');
    await expect(scheduleListEntry(page)).toBeVisible();
    await waitForPersisted(page, 'schedule.getScheduleEntries');
    await expect(page.getByText(/^Stand: /)).toHaveCount(0);

    await context.setOffline(true);
    await cutTrpc(context);

    await page.goto('/app/schedule');
    await expect(page.getByText(/^Stand: (heute|gestern), \d\d:\d\d$/)).toBeVisible();
    await scheduleListEntry(page).click();
    await expect(page.getByRole('heading', { level: 1, name: scheduleEntry.title })).toBeVisible();
    await expect(page.getByText(/^Stand: (heute|gestern), \d\d:\d\d$/).last()).toBeInViewport();

    // a phone not opened for longer than the query cache lasts has only the copy left; from a
    // page without the app, which would write its cache back
    await page.goto('/manifest.webmanifest');
    await page.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open('conveniat-db');
          open.addEventListener('error', () => reject(new Error('no database')));
          open.addEventListener('success', () => {
            const write = open.result.transaction('keyval', 'readwrite');
            write.objectStore('keyval').delete('conveniat-query-cache-idb');
            write.addEventListener('complete', () => {
              open.result.close();
              resolve();
            });
          });
        }),
    );
    await page.goto('/app/schedule');
    await expect(scheduleListEntry(page)).toBeVisible();
    await expect(page.getByText(/^Stand: (heute|gestern), \d\d:\d\d$/)).toBeVisible();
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
    const cacheNames = {
      pages: await nameOfPageCache(page),
      payloads: await nameOfPageCache(page, 'next-rsc-cache-'),
    };
    const savedPages = await page.evaluate(async (names) => {
      const pages = await caches.open(names.pages);
      // the app saves the list by itself; here its save has failed
      await pages.delete('/app/schedule');
      await caches.delete(names.payloads);
      const saved = await pages.keys();
      return saved.map(({ url }) => new URL(url)).map(({ pathname, search }) => pathname + search);
    }, cacheNames);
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

  test('should say that the open block was deleted once the server says so, and forget it', async ({
    page,
    context,
  }) => {
    await page.goto('/app/schedule');
    await waitForServiceWorker(page);
    await page.goto('/app/schedule');
    await expect(scheduleListEntry(page)).toBeVisible();
    await waitForPersisted(page, 'schedule.getScheduleEntries');
    const heading = page.getByRole('heading', { level: 1, name: scheduleEntry.title });
    const deleted = page.getByText('Diesen Block gibt es nicht mehr');

    // no answer leaves the stored block as it is
    await cutTrpc(context);
    await page.goto(`/app/schedule?id=${scheduleEntry.id}`);
    await expect(heading).toBeVisible();
    await context.setOffline(true);
    await expect(heading).toBeVisible();
    await expect(deleted).toBeHidden();

    // the list is still the one from before the edit, as the server sends it once
    await context.unroute('**/api/trpc/**');
    await mockAppBackend(context, { 'schedule.getById': null });
    await context.setOffline(false);

    await expect(deleted).toBeVisible({ timeout: 30_000 });
    await expect(heading).toBeHidden();
    await expect(scheduleListEntry(page)).toBeHidden();

    // the persister writes at most once a second
    await page.waitForTimeout(2000);
    await context.setOffline(true);
    await cutTrpc(context);
    await page.goto(`/app/schedule?id=${scheduleEntry.id}`);
    await expect(page.getByText('Du bist offline').first()).toBeVisible();
    await expect(heading).toBeHidden();
    await expect(scheduleListEntry(page)).toBeHidden();
  });
});

const answersFor = (isLeader: boolean): Record<string, unknown> => {
  const notes = { safety: 'Helm tragen.' } satisfies RouterOutputs['schedule']['getLeaderNotes'];
  return {
    'schedule.getScheduleEntries': [
      { ...scheduleEntry, hasLeaderSection: true },
    ] satisfies RouterOutputs['schedule']['getScheduleEntries'],
    'schedule.getLeaderAccess': isLeader,
    'schedule.getLeaderNotes': isLeader ? notes : null,
    'schedule.getLeaderNotesList': (isLeader
      ? { [scheduleEntry.id]: notes }
      : null) satisfies RouterOutputs['schedule']['getLeaderNotesList'],
  };
};
const missingNotes = (page: Page): Locator => page.getByText('Angaben für Leitende fehlen');
const safetyTab = (page: Page): Locator => page.getByRole('tab', { name: 'Sicherheit' });

/** Opens the programme's list online, so the phone knows the block, and then the block offline. */
const openBlockOffline = async (page: Page, context: BrowserContext): Promise<void> => {
  // a phone's width: a wide screen opens the first block of the day beside the list
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/app/schedule');
  await waitForServiceWorker(page);
  await page.reload();
  await expect(scheduleListEntry(page)).toBeVisible();
  await waitForPersisted(page, 'schedule.getScheduleEntries', 'schedule.getLeaderAccess');
  await context.setOffline(true);
  await cutTrpc(context);
  await page.reload();
  await scheduleListEntry(page).click();
  await expect(page.getByRole('heading', { level: 1, name: scheduleEntry.title })).toBeVisible();
};

const download = async (page: Page): Promise<void> => {
  await page.goto('/app/settings');
  await waitForServiceWorker(page);
  await page.getByRole('switch', { name: 'Offline-Modus' }).click();
  await expect(page.getByText('Heruntergeladen', { exact: true })).toBeVisible({
    timeout: 90_000,
  });
};

test.describe('Notes for Leitende, offline, of a block that was never opened', () => {
  test('come with the download', async ({ page, context }) => {
    test.setTimeout(120_000);
    await signIn(context);
    await mockAppBackend(context, answersFor(true));
    await download(page);
    await waitForPersisted(page, 'schedule.getLeaderNotesList');

    await openBlockOffline(page, context);

    await safetyTab(page).click();
    await expect(page.getByText('Helm tragen.')).toBeVisible();
    await expect(missingNotes(page)).toBeHidden();
  });

  test('are said to be missing without the download', async ({ page, context }) => {
    await signIn(context);
    await mockAppBackend(context, answersFor(true));

    await openBlockOffline(page, context);

    await expect(missingNotes(page)).toBeVisible();
  });

  test('are not mentioned to a participant', async ({ page, context }) => {
    await signIn(context);
    await mockAppBackend(context, answersFor(false));

    await openBlockOffline(page, context);

    await expect(missingNotes(page)).toBeHidden();
    await expect(safetyTab(page)).toBeHidden();
  });
});
