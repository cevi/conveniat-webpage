import { expect, test } from '@playwright/test';

import {
  nameOfPageCache,
  NATIVE_APP_USER_AGENT,
  waitForServiceWorker,
} from './fixtures/offline-app-data';
import { startSlowServer } from './fixtures/slow-server';

/**
 * A page that fails on the server after its first part went out is still a 200. It is shown, but
 * the copy for offline use stays the last good one. Runs against a production build, whose real
 * Flight data the worker has to read up to the error.
 */
for (const { name, path, userAgent } of [
  { name: 'website', path: '/', userAgent: undefined },
  { name: 'app', path: '/app/emergency', userAgent: NATIVE_APP_USER_AGENT },
]) {
  test.describe(name, () => {
    test.use({ ...(userAgent === undefined ? {} : { userAgent }) });

    test('a page that failed on the server does not replace the saved copy', async ({
      page,
      context,
      baseURL,
    }) => {
      const server = await startSlowServer(baseURL ?? '');
      const failed = page.locator('body[data-failed]');
      const savedPages = async (): Promise<string[]> =>
        page.evaluate(
          async ({ name: cacheName, pathname }) => {
            const cache = await caches.open(cacheName);
            const saved = await cache.match(pathname, { ignoreSearch: true, ignoreVary: true });
            return saved === undefined ? [] : [await saved.text()];
          },
          { name: await nameOfPageCache(page), pathname: path },
        );
      try {
        await page.goto(`${server.url}${path}`);
        await waitForServiceWorker(page);
        // once more with the worker in control, which then keeps a copy
        await page.goto(`${server.url}${path}`);
        await expect.poll(savedPages).toHaveLength(1);

        server.failsToRender = true;
        await page.goto(`${server.url}${path}`);
        await expect(failed).toBeAttached();
        // the copy is written after the page arrived
        await page.waitForTimeout(1000);

        await context.setOffline(true);
        await page.goto(`${server.url}${path}`);
        await expect(page.getByRole('navigation').first()).toBeAttached();
        await expect(failed).not.toBeAttached();
      } finally {
        server.close();
      }
    });
  });
}
