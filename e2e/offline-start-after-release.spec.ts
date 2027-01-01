import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import {
  downloadOfflinePages,
  NATIVE_APP_USER_AGENT,
  scheduleEntry,
  waitForPersisted,
  waitForSavedPages,
  waitForServiceWorker,
} from './fixtures/offline-app-data';
import type { SlowServer } from './fixtures/slow-server';
import { startSlowServer } from './fixtures/slow-server';

/** What the installed app opens. */
const START = '/entrypoint?app-mode=true';

/** The caches with pages on the phone, one per build. */
const pageCaches = (page: Page): Promise<string[]> =>
  page.evaluate(async () => {
    const names = await caches.keys();
    return names.filter((name) => name.startsWith('pages-cache-'));
  });

const startApp = async (context: BrowserContext, server: SlowServer): Promise<Page> => {
  const page = await context.newPage();
  await page.goto(`${server.url}${START}`);
  await expect(page.getByText('Hallo Lena')).toBeVisible();
  return page;
};

/** Installs the app and closes it once the phone has the pages it always keeps. */
const installApp = async (
  context: BrowserContext,
  server: SlowServer,
  meanwhile?: (page: Page) => Promise<void>,
): Promise<string[]> => {
  await context.addInitScript(() => {
    localStorage.setItem('onboarding-complete', 'true');
  });
  const firstStart = await context.newPage();
  await firstStart.goto(`${server.url}/app/dashboard?app-mode=true`);
  await waitForServiceWorker(firstStart);
  await waitForSavedPages(firstStart);
  await waitForPersisted(firstStart, 'schedule.getScheduleEntries');
  await meanwhile?.(firstStart);
  const caches = await pageCaches(firstStart);
  await firstStart.close();
  // the second start leaves who is logged in on the phone
  const secondStart = await startApp(context, server);
  await secondStart.close();
  return caches;
};

/** Opens the app once the next release is out, and closes it when its worker took over. */
const updateApp = async (
  context: BrowserContext,
  server: SlowServer,
  before: string[],
): Promise<void> => {
  const start = await startApp(context, server);
  await expect
    .poll(
      async () => {
        const now = await pageCaches(start);
        return now.length === 1 && !before.includes(now[0] ?? '');
      },
      { timeout: 30_000 },
    )
    .toBe(true);
  await start.close();
};

test.describe('the app after a release', () => {
  test.use({ userAgent: NATIVE_APP_USER_AGENT });
  let server: SlowServer;

  test.beforeEach(async ({ baseURL }) => {
    server = await startSlowServer(baseURL ?? '');
  });
  test.afterEach(() => server.close());

  /**
   * After a release the app is opened for a moment on a slow connection: the worker and the pages
   * of the new release arrive, its scripts and styles do not. The next start, without a
   * connection, needs the previous release as a whole.
   */
  test('starts offline with the last complete release', async ({ context }) => {
    const previous = await installApp(context, server);

    server.runsNextRelease = true;
    server.losesNextFiles = true;
    const shortStart = await context.newPage();
    await shortStart.goto(`${server.url}${START}`, { waitUntil: 'commit' });
    await shortStart.waitForURL('**/app/dashboard', { waitUntil: 'commit' });
    // what the worker saves, it saves after the page arrived
    await shortStart.waitForTimeout(1000);
    await shortStart.close();

    await context.setOffline(true);
    const offlineStart = await startApp(context, server);
    await expect(offlineStart.locator('body[data-next-release]')).not.toBeAttached();
    await offlineStart.locator('a[href$="/app/schedule"]').first().click();
    await offlineStart.waitForURL((url) => url.pathname === '/app/schedule');
    await offlineStart.close();

    // open for long enough, the new release is complete and takes its place
    await context.setOffline(false);
    server.losesNextFiles = false;
    await updateApp(context, server, previous);

    await context.setOffline(true);
    const nextStart = await startApp(context, server);
    await expect(nextStart.locator('body[data-next-release]')).toBeAttached();
    await nextStart.goto(`${server.url}/app/schedule`);
    await expect(nextStart.getByRole('link', { name: scheduleEntry.title })).toBeVisible();
  });

  test('has every page of the download offline, also the map, which loads its code late', async ({
    context,
  }) => {
    test.setTimeout(150_000);
    const previous = await installApp(context, server, downloadOfflinePages);

    server.runsNextRelease = true;
    await updateApp(context, server, previous);

    await context.setOffline(true);
    const page = await startApp(context, server);
    await page.goto(`${server.url}/app/map`);
    await expect(page.locator('body[data-next-release]')).toBeAttached();
    await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible();
  });

  test('a page that stays open still gets the code it loads late', async ({ context }) => {
    const previous = await installApp(context, server);
    const open = await startApp(context, server);
    const lateFile = await open.evaluate(async () => {
      const names = await caches.keys();
      const precache = await caches.open(names.find((name) => name.includes('precache')) ?? '');
      const files = await precache.keys();
      return files.map(({ url }) => url).find((url) => url.includes('/static/chunks/')) ?? '';
    });

    server.runsNextRelease = true;
    await updateApp(context, server, previous);

    const status = await open.evaluate(async (url) => {
      const answer = await fetch(url.replace(/\?.*/, ''));
      return answer.status;
    }, lateFile);
    expect(status).toBe(200);
  });
});

test('a visitor of the website does not keep the pages of an earlier release', async ({
  page,
  context,
  baseURL,
}) => {
  const server = await startSlowServer(baseURL ?? '');
  try {
    await page.goto(`${server.url}/`);
    await waitForServiceWorker(page);
    await page.goto(`${server.url}/`);
    await expect.poll(() => pageCaches(page)).toHaveLength(1);
    const [previous] = await pageCaches(page);

    server.runsNextRelease = true;
    await page.goto(`${server.url}/manifest.webmanifest`);
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      await registration?.update();
    });
    await expect.poll(() => pageCaches(page), { timeout: 30_000 }).not.toContain(previous);

    await context.setOffline(true);
    await page.goto(`${server.url}/`);
    await expect(page.getByText(/offline/i).first()).toBeVisible();
  } finally {
    server.close();
  }
});
