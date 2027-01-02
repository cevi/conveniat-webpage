import { expect, test } from '@playwright/test';

/**
 * A missing file at the root answers 404, not a 200 HTML page.
 *
 * Next.js answers a partially prerendered route with the status of its prerendered shell, and
 * the catch-all `(not-found)` route used to wait for the request before reaching `notFound()`,
 * so that status was 200. Search engines indexed these URLs and the service worker cached the
 * HTML under them.
 *
 * Runs against a production build; `next dev` does not prerender.
 */

for (const path of ['/logo-missing.svg', '/x.png', '/imgs/missing.webp']) {
  test(`${path} answers 404`, async ({ request }) => {
    const response = await request.get(path);

    expect(response.status()).toBe(404);
  });
}

test('a file that exists still answers 200', async ({ request }) => {
  const response = await request.get('/favicon.ico');

  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toBe('image/x-icon');
});

/**
 * A CMS path without a published page answers 404 too. The proxy rewrites it to the
 * prerendered `~not-found` route, because the catch-all CMS route answers with the 200 of its
 * shell however its page ends, see `src/proxy/page-status-proxy.ts`.
 */
for (const path of ['/does-not-exist', '/fr/does-not-exist', '/blog/does-not-exist']) {
  test(`${path} answers 404`, async ({ request }) => {
    const response = await request.get(path);

    expect(response.status()).toBe(404);
  });
}

test('the 404 page of a CMS path speaks the language of the path', async ({ page }) => {
  const response = await page.goto('/fr/does-not-exist');

  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: '404 - Page non trouvée' })).toBeVisible();
});

/**
 * A CMS page that needs a login answers 401 to a visitor without one, for the same reason: the
 * proxy rewrites it to the prerendered `~unauthorized` route. The seeded `intern` page is for
 * signed-in users only.
 */
test('a page that needs a login answers 401 and asks to log in', async ({ page }) => {
  const response = await page.goto('/intern');

  expect(response?.status()).toBe(401);
  await expect(page.getByRole('button', { name: 'Anmelden mit Cevi.DB' })).toBeVisible();
});

/**
 * An address below `/app/` that no page matches shows the 404 page of the app, with the tab bar
 * and the way back to Home. The status depends on the design too: each one has its own shell.
 */
for (const appMode of ['true', 'false']) {
  test(`an unknown app address answers 404 with x-app-mode ${appMode}`, async ({ request }) => {
    for (const path of ['/app/does-not-exist', '/fr/app/does-not-exist', '/app/map/a/b']) {
      const response = await request.get(path, { headers: { 'x-app-mode': appMode } });

      expect(response.status(), path).toBe(404);
    }
  });
}

test('an unknown app address leads back to Home', async ({ page }) => {
  await page.setExtraHTTPHeaders({ 'x-app-mode': 'true' });
  await page.goto('/fr/app/does-not-exist');

  await expect(page.getByText('Page introuvable')).toBeVisible();
  await page.getByRole('link', { name: "Aller à l'accueil" }).click();
  await expect(page).toHaveURL(/\/app\/dashboard$/);
});
