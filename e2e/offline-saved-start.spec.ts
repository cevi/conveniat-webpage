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
/** A wait for a page, then one for the session: a start that waits for either fails below. */
const ANSWER_MS = 2500;

test('a start on slow wifi shows the saved dashboard at once and a line while it refreshes', async ({
  context,
  baseURL,
}) => {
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
    await firstStart.close();

    server.delayMs = ANSWER_MS;
    const nextStart = await context.newPage();
    // the app was closed for longer than its data stays fresh
    await nextStart.clock.install({ time: Date.now() + 60 * 60 * 1000 });
    await nextStart.goto(`${server.url}${START}`, { waitUntil: 'commit' });
    await expect(nextStart.getByText('Hallo Lena')).toBeVisible({ timeout: 2000 });

    const line = nextStart.locator(String.raw`header .h-0\.5`);
    await expect(line).toHaveCSS('opacity', '1');
    await expect(line).toHaveCSS('opacity', '0', { timeout: 10_000 });
    await expect(nextStart.getByText('Hallo Lena')).toBeVisible();
  } finally {
    server.close();
  }
});
