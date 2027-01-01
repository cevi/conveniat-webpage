import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import {
  NATIVE_APP_USER_AGENT,
  waitForPersisted,
  waitForServiceWorker,
} from './fixtures/offline-app-data';
import { startSlowServer } from './fixtures/slow-server';

test.use({ userAgent: NATIVE_APP_USER_AGENT });

/** What the installed app opens. */
const START = '/entrypoint?app-mode=true';

/** The dashboard as it is saved on the phone. */
const savedDashboard = (page: Page): Promise<string> =>
  page.evaluate(async () => {
    const pages = await caches.open('pages-cache-v1');
    const saved = await pages.match('/app/dashboard', { ignoreVary: true });
    return saved === undefined ? '' : await saved.text();
  });

/**
 * After a release the app is opened for a moment on a slow connection: the page of the new release
 * arrives, its scripts and styles do not. The next start, without a connection, needs the previous
 * release as a whole.
 */
test('starts offline with the last complete release', async ({ context, baseURL }) => {
  const server = await startSlowServer(baseURL ?? '');
  try {
    await context.addInitScript(() => {
      localStorage.setItem('onboarding-complete', 'true');
    });

    // the first load installs the worker, the second one leaves its pages in the caches
    const firstStart = await context.newPage();
    await firstStart.goto(`${server.url}/app/dashboard?app-mode=true`);
    await waitForServiceWorker(firstStart);
    await firstStart.goto(`${server.url}${START}`);
    await expect(firstStart.getByText('Hallo Lena')).toBeVisible();
    await waitForPersisted(firstStart, 'schedule.getScheduleEntries');
    await expect.poll(() => savedDashboard(firstStart)).not.toBe('');
    await firstStart.close();

    server.runsNextRelease = true;
    server.losesNextFiles = true;
    const shortStart = await context.newPage();
    await shortStart.goto(`${server.url}${START}`, { waitUntil: 'commit' });
    await shortStart.waitForURL('**/app/dashboard', { waitUntil: 'commit' });
    // what the worker saves, it saves after the page arrived
    await shortStart.waitForTimeout(1000);
    await shortStart.close();

    await context.setOffline(true);
    const offlineStart = await context.newPage();
    await offlineStart.goto(`${server.url}${START}`);
    await expect(offlineStart.getByText('Hallo Lena')).toBeVisible();
    await expect(offlineStart.locator('body[data-next-release]')).not.toBeAttached();
    await offlineStart.locator('a[href$="/app/schedule"]').first().click();
    await offlineStart.waitForURL((url) => url.pathname === '/app/schedule');
    await offlineStart.close();

    // open for long enough, the new release is complete and takes its place
    await context.setOffline(false);
    server.losesNextFiles = false;
    const longStart = await context.newPage();
    await longStart.goto(`${server.url}${START}`);
    await expect
      .poll(() => savedDashboard(longStart), { timeout: 15_000 })
      .toContain('data-next-release');
  } finally {
    server.close();
  }
});
