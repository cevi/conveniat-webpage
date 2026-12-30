import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { rm } from 'node:fs/promises';

import { NATIVE_APP_USER_AGENT, waitForServiceWorker } from './fixtures/offline-app-data';
import { startSlowServer } from './fixtures/slow-server';

/** The switch of the offline download in the settings. */
const offlineSwitch = (page: Page): ReturnType<Page['getByRole']> =>
  page.getByRole('switch', { name: 'Offline-Modus' });

test('a download cut short by closing the app is finished by the next starts', async ({
  playwright,
  browserName,
  baseURL,
}) => {
  test.setTimeout(240_000);
  const server = await startSlowServer(baseURL ?? '');
  const profile = test.info().outputPath('profile');
  let app: BrowserContext | undefined;

  /** Starts the app as after a tap on its icon. Closing the browser stops the worker as well. */
  const start = async (at: string): Promise<Page> => {
    await app?.close();
    app = await playwright[browserName].launchPersistentContext(profile, {
      userAgent: NATIVE_APP_USER_AGENT,
    });
    const page = app.pages()[0] ?? (await app.newPage());
    await page.goto(`${server.url}${at}`);
    return page;
  };

  try {
    const first = await start('/app/settings?app-mode=true');
    await waitForServiceWorker(first);
    server.delayMs = 1000;
    await offlineSwitch(first).click();
    await expect(first.getByText('Lädt...')).toBeVisible();
    await first.waitForTimeout(1000);

    // the second start is too short as well
    const second = await start('/app/settings');
    await expect(second.getByText('Noch nicht fertig')).toBeVisible();
    await expect(second.getByText('Lädt...')).toBeVisible({ timeout: 15_000 });

    server.delayMs = 0;
    const third = await start('/app/settings');
    await expect(third.getByText('Heruntergeladen', { exact: true })).toBeVisible({
      timeout: 120_000,
    });
    await expect(offlineSwitch(third)).toBeChecked();

    server.close();
    const offline = await start('/app/schedule');
    await expect(offline.getByText('Morning Camp Gathering').first()).toBeVisible();
  } finally {
    await app?.close();
    server.close();
    await rm(profile, { recursive: true, force: true });
  }
});
