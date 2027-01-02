import type { BrowserContext, Locator, Page, Route } from '@playwright/test';
import { expect, test } from '@playwright/test';

import { requireServiceWorkerRouting } from './fixtures/offline-app-data';
import { signIn } from './fixtures/sign-in';

/**
 * A map annotation edited in the CMS has to reach an installed app, and the persisted query cache
 * must not stop it from doing so, neither when a screen opens nor when the user presses "Update"
 * in the offline settings. At the same time a device without a connection, or with one that
 * drops every request, has to keep showing what it downloaded before.
 *
 * Runs against a service-worker build with a real Cevi.DB sign-in through the fake OAuth server.
 * The server keeps answering every tRPC call; only the map annotations (and, where a scenario
 * needs one, the schedule) are replaced by a version the test controls, like an editor changing
 * the annotation between two visits.
 */

const ANNOTATION_ID = 'e2e-offline-refresh-annotation';
const MAP_URL = `/app/map?locationId=${ANNOTATION_ID}`;
const SCHEDULE_ENTRY_TITLE = 'Hofprogramm Cevi Uster: Seilbrücke bauen';

/** Name of the annotation as the editor saved it in the given version. */
const annotationTitle = (version: string): string => `Treffpunkt Cevi Uster ${version}`;

/** The map query trusts its data for two minutes (`CAMP_CONTENT_REFRESH_INTERVAL`). */
const MAP_STALE_TIME_MS = 2 * 60 * 1000;
const OLDER_THAN_STALE_TIME_MS = MAP_STALE_TIME_MS + 60 * 1000;

/** Where `createQueryPersister` keeps the German map annotations. */
const IDB_DATABASE = 'conveniat-db';
const IDB_STORE = 'keyval';
const MAP_CACHE_KEY =
  'conveniat-public-cache:[["map","getMapAnnotations"],{"input":{"locale":"de"},"type":"query"}]';

/**
 * What the app error boundary shows. The offline banner reads "Du bist offline" too, and is
 * expected and fine, so `expectNoErrorScreen` skips text inside it.
 */
const ERROR_TEXTS = [
  'Es ist ein Fehler aufgetreten',
  'Du bist offline',
  'Diese Seite konnte nicht geladen werden, da keine Netzwerkverbindung besteht.',
];

interface FakeServer {
  /** Version of the annotation the server currently hands out. */
  mapVersion: string;
  /** Every tRPC request fails at the network level, as on a flaky camp wifi. */
  failTrpc: boolean;
  /** How often the server was asked for the map annotations. */
  mapRequests: number;
  /** How often a map request was attempted while `failTrpc` dropped it. */
  droppedMapRequests: number;
}

const createAnnotation = (version: string): Record<string, unknown> => ({
  id: ANNOTATION_ID,
  title: annotationTitle(version),
  images: [],
  geometry: { coordinates: [8.301_211, 46.502_822] },
  icon: 'MapPin',
  color: '#47564c',
  importance: 'high',
  enableSupportChat: false,
  hiddenOnDefaultMap: false,
  showLabel: true,
});

const createScheduleEntry = (): Record<string, unknown> => ({
  id: 'e2e-offline-refresh-entry',
  title: SCHEDULE_ENTRY_TITLE,
  description: {
    root: { type: 'root', children: [], direction: 'ltr', format: '', indent: 0, version: 1 },
  },
  timeslot: { date: '2027-07-26', time: '14:00' },
  enable_enrolment: false,
  organiser: [],
});

interface TrpcBatchEntry {
  result?: { data?: { json?: unknown } };
  error?: unknown;
}

const patchMapAnswer = (entry: TrpcBatchEntry | undefined, version: string): TrpcBatchEntry => {
  const real = entry?.result?.data?.json as
    | { campMapAnnotationPoints?: { id: string }[]; campMapAnnotationPolygons?: unknown[] }
    | undefined;
  const otherPoints = (real?.campMapAnnotationPoints ?? []).filter((p) => p.id !== ANNOTATION_ID);
  return {
    result: {
      data: {
        json: {
          campMapAnnotationPoints: [...otherPoints, createAnnotation(version)],
          campMapAnnotationPolygons: real?.campMapAnnotationPolygons ?? [],
        },
      },
    },
  };
};

/**
 * Lets the real server answer every tRPC batch and swaps in the test's version of the map
 * annotations and the schedule. Routed on the context, so requests the service worker forwards
 * are caught as well.
 */
const installFakeServer = async (context: BrowserContext): Promise<FakeServer> => {
  requireServiceWorkerRouting();
  const server: FakeServer = {
    mapVersion: 'v1',
    failTrpc: false,
    mapRequests: 0,
    droppedMapRequests: 0,
  };

  await context.route('**/api/trpc/**', async (route: Route) => {
    if (server.failTrpc) {
      if (route.request().url().includes('map.getMapAnnotations')) server.droppedMapRequests += 1;
      await route.abort('internetdisconnected');
      return;
    }

    const url = new URL(route.request().url());
    const procedures = decodeURIComponent(url.pathname.slice('/api/trpc/'.length)).split(',');
    const touchesMap = procedures.includes('map.getMapAnnotations');
    const touchesSchedule =
      procedures.includes('schedule.getScheduleEntries') || procedures.includes('schedule.getById');
    if (!touchesMap && !touchesSchedule) {
      await route.fallback();
      return;
    }

    const response = await route.fetch();
    let body: TrpcBatchEntry[];
    try {
      body = (await response.json()) as TrpcBatchEntry[];
    } catch {
      await route.fulfill({ response });
      return;
    }

    const version = server.mapVersion;
    const patched = procedures.map((procedure, index) => {
      if (procedure === 'map.getMapAnnotations') {
        server.mapRequests += 1;
        return patchMapAnswer(body[index], version);
      }
      if (procedure === 'schedule.getScheduleEntries') {
        return { result: { data: { json: [createScheduleEntry()] } } };
      }
      // a wide screen opens a block beside the list, and the real server does not know this one
      if (procedure === 'schedule.getById') {
        return { result: { data: { json: createScheduleEntry() } } };
      }
      return body[index] ?? { result: { data: {} } };
    });

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(patched),
    });
  });

  return server;
};

interface PersistedMapQuery {
  titles: string[];
  dataUpdatedAt: number;
}

/** The German map annotations in the persisted query cache, as the next start restores them. */
const readPersistedMap = (page: Page): Promise<PersistedMapQuery | undefined> =>
  page.evaluate(
    async ({ database, store, key, annotationId }) => {
      // an empty string stands for "nothing persisted yet"
      const raw = await new Promise<string>((resolve) => {
        const open = indexedDB.open(database);
        open.addEventListener('error', () => resolve(''));
        open.addEventListener('success', () => {
          const db = open.result;
          if (!db.objectStoreNames.contains(store)) {
            db.close();
            resolve('');
            return;
          }
          const get = db.transaction(store, 'readonly').objectStore(store).get(key);
          get.addEventListener('success', () => {
            db.close();
            resolve((get.result as string | undefined) ?? '');
          });
          get.addEventListener('error', () => {
            db.close();
            resolve('');
          });
        });
      });
      if (raw === '') return;

      interface Query {
        queryKey: [string[], { input?: { locale?: string } }?];
        state: {
          dataUpdatedAt: number;
          data?: { campMapAnnotationPoints?: { id: string; title: string }[] };
        };
      }
      const blob = JSON.parse(raw) as { json: { clientState: { queries: Query[] } } };
      const query = blob.json.clientState.queries.find(
        (q) =>
          q.queryKey[0].join('.') === 'map.getMapAnnotations' &&
          q.queryKey[1]?.input?.locale === 'de',
      );
      if (query === undefined) return;
      return {
        titles: (query.state.data?.campMapAnnotationPoints ?? [])
          .filter((point) => point.id === annotationId)
          .map((point) => point.title),
        dataUpdatedAt: query.state.dataUpdatedAt,
      };
    },
    { database: IDB_DATABASE, store: IDB_STORE, key: MAP_CACHE_KEY, annotationId: ANNOTATION_ID },
  );

const persistedMapTitle = async (page: Page): Promise<string | undefined> => {
  const persisted = await readPersistedMap(page);
  return persisted?.titles[0];
};

/**
 * Moves the persisted map back in time, as if the app had last been open longer ago than the map trusts it.
 * Runs on a page outside the app, so no mounted query client writes the blob back meanwhile.
 */
const agePersistedMap = async (page: Page, byMs: number): Promise<void> => {
  await page.goto('/api/auth/csrf');
  await page.evaluate(
    async ({ database, store, key, by }) => {
      await new Promise<void>((resolve, reject) => {
        const open = indexedDB.open(database);
        open.addEventListener('error', () => reject(new Error('cannot open the query cache')));
        open.addEventListener('success', () => {
          const db = open.result;
          const transaction = db.transaction(store, 'readwrite');
          const objectStore = transaction.objectStore(store);
          const get = objectStore.get(key);
          get.addEventListener('success', () => {
            const blob = JSON.parse(get.result as string) as {
              json: { clientState: { queries: { state: { dataUpdatedAt: number } }[] } };
            };
            for (const query of blob.json.clientState.queries) {
              if (query.state.dataUpdatedAt > 0) query.state.dataUpdatedAt -= by;
            }
            objectStore.put(JSON.stringify(blob), key);
          });
          transaction.addEventListener('complete', () => {
            db.close();
            resolve();
          });
          transaction.addEventListener('error', () => reject(new Error('cannot age the map')));
        });
      });
    },
    { database: IDB_DATABASE, store: IDB_STORE, key: MAP_CACHE_KEY, by: byMs },
  );
};

const annotationHeading = (page: Page, version: string): Locator =>
  page.getByRole('heading', { name: annotationTitle(version), exact: true });

/** Opens the map on the test annotation and waits until its drawer shows the given version. */
const openMapShowing = async (page: Page, version: string, timeout = 20_000): Promise<void> => {
  await page.goto(MAP_URL);
  await expect(annotationHeading(page, version)).toBeVisible({ timeout });
};

/** Narrows a locator to the elements that are not part of the offline banner. */
const OUTSIDE_OFFLINE_BANNER = 'xpath=self::*[not(ancestor-or-self::*[@role="status"])]';

const expectNoErrorScreen = async (page: Page): Promise<void> => {
  for (const text of ERROR_TEXTS) {
    await expect(page.getByText(text, { exact: true }).locator(OUTSIDE_OFFLINE_BANNER)).toHaveCount(
      0,
    );
  }
};

const expectNoMapSpinner = async (page: Page): Promise<void> => {
  await expect(page.locator('div.animate-spin.rounded-full')).toHaveCount(0, { timeout: 15_000 });
};

/** Waits until the service worker controls the page, so offline navigations have a server. */
const waitForServiceWorker = async (page: Page): Promise<void> => {
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, {
    timeout: 30_000,
  });
};

/**
 * The offline content's settings row: its state, its switch, "Update" and the progress below.
 * The switch sits in the row's action area, inside the line with the title, inside the row.
 */
const offlineRow = (page: Page): Locator =>
  page.getByRole('switch', { name: 'Offline-Modus' }).locator('xpath=ancestor::div[3]');

const updateButton = (page: Page): Locator =>
  offlineRow(page).getByRole('button', { name: 'Aktualisieren' });

/** Turns on the offline content in the settings and waits until the download reports done. */
const enableOfflineContent = async (page: Page): Promise<void> => {
  await page.goto('/app/settings');
  await waitForServiceWorker(page);
  const row = offlineRow(page);
  await expect(row).toBeVisible({ timeout: 20_000 });
  const toggle = row.getByRole('switch');
  if ((await toggle.getAttribute('aria-checked')) !== 'true') {
    await toggle.click();
  }
  await expect(row.getByText('Heruntergeladen', { exact: true })).toBeVisible({ timeout: 90_000 });
  await expect(updateButton(page)).toBeVisible({ timeout: 90_000 });
};

/** Presses "Update" and waits for the download to finish, however long that may be. */
const pressUpdateAndWait = async (
  page: Page,
  timeout: number,
  result = 'Heruntergeladen',
): Promise<number> => {
  const button = updateButton(page);
  await expect(button).toBeVisible({ timeout: 20_000 });

  // A download can finish faster than an assertion polls, so remember whether the progress
  // ("Lädt...") was ever on screen instead of trying to catch it there.
  await page.evaluate(() => {
    const state = globalThis as unknown as { sawDownloadProgress?: boolean };
    state.sawDownloadProgress = false;
    const observer = new MutationObserver(() => {
      if ((document.body.textContent ?? '').includes('Lädt...')) {
        state.sawDownloadProgress = true;
        observer.disconnect();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  });

  const startedAt = Date.now();
  await button.click();
  await expect
    .poll(() =>
      page.evaluate(
        () => (globalThis as unknown as { sawDownloadProgress?: boolean }).sawDownloadProgress,
      ),
    )
    .toBe(true);
  // the button makes way for the progress bar while the download runs, and comes back after it
  await expect(button).toBeVisible({ timeout });
  await expect(offlineRow(page).getByText('Lädt...')).toHaveCount(0);
  await expect(offlineRow(page).getByText(result, { exact: true })).toBeVisible();
  return Date.now() - startedAt;
};

test.describe('Map annotations edited in the CMS reach an installed app', () => {
  test.describe.configure({ timeout: 180_000 });

  test('A: online, a map opened after two minutes shows the edited annotation', async ({
    page,
    context,
  }) => {
    const server = await installFakeServer(context);
    await signIn(context);

    await openMapShowing(page, 'v1');
    await expect
      .poll(() => persistedMapTitle(page), { timeout: 15_000 })
      .toBe(annotationTitle('v1'));

    // an editor renames the annotation; the app is opened again a few minutes later
    server.mapVersion = 'v2';
    await agePersistedMap(page, OLDER_THAN_STALE_TIME_MS);
    const requestsBeforeReopen = server.mapRequests;

    await page.goto(MAP_URL);

    await expect(annotationHeading(page, 'v2')).toBeVisible({ timeout: 20_000 });
    await expect(annotationHeading(page, 'v1')).toHaveCount(0);
    expect(server.mapRequests).toBeGreaterThan(requestsBeforeReopen);
    // and it is what the next start restores
    await expect
      .poll(() => persistedMapTitle(page), { timeout: 15_000 })
      .toBe(annotationTitle('v2'));
  });

  test('A2: online, a map opened within two minutes does not ask the server again', async ({
    page,
    context,
  }) => {
    const server = await installFakeServer(context);
    await signIn(context);

    await openMapShowing(page, 'v1');
    await expect
      .poll(() => persistedMapTitle(page), { timeout: 15_000 })
      .toBe(annotationTitle('v1'));

    server.mapVersion = 'v2';
    await page.goto('/api/auth/csrf');
    const requestsBeforeReopen = server.mapRequests;
    await openMapShowing(page, 'v1');
    // give a refetch every chance to land before judging that there was none
    await page.waitForTimeout(3000);

    await expect(annotationHeading(page, 'v1')).toBeVisible();
    expect(server.mapRequests).toBe(requestsBeforeReopen);
  });

  test('B: offline, the map shows the annotations it last had', async ({ page, context }) => {
    const server = await installFakeServer(context);
    await signIn(context);
    await enableOfflineContent(page);

    await openMapShowing(page, 'v1');
    await expect
      .poll(() => persistedMapTitle(page), { timeout: 15_000 })
      .toBe(annotationTitle('v1'));
    server.mapVersion = 'v2';
    await agePersistedMap(page, OLDER_THAN_STALE_TIME_MS);
    await page.goto(MAP_URL, { waitUntil: 'networkidle' });
    // whichever version this build ends up with online is what it has to show offline; give a
    // refetch time to land and the persister (throttled to a second) time to write it
    await page.waitForTimeout(3000);
    const lastShown =
      (await page.locator('h2', { hasText: 'Treffpunkt Cevi Uster' }).textContent()) ?? '';
    await expect.poll(() => persistedMapTitle(page), { timeout: 15_000 }).toBe(lastShown);
    test.info().annotations.push({ type: 'shown before going offline', description: lastShown });

    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    server.mapVersion = 'v3';
    await context.setOffline(true);
    const requestsWhileOffline = server.mapRequests;

    await page.goto(MAP_URL, { waitUntil: 'domcontentloaded' });

    await expect(page.getByRole('heading', { name: lastShown, exact: true })).toBeVisible({
      timeout: 20_000,
    });
    await expectNoMapSpinner(page);
    await page.waitForTimeout(5000);
    await expect(page.getByRole('heading', { name: lastShown, exact: true })).toBeVisible();
    await expectNoErrorScreen(page);
    expect(pageErrors).toEqual([]);
    expect(server.mapRequests).toBe(requestsWhileOffline);
  });

  test('B2: offline, the search of the map lies below the offline banner', async ({
    page,
    context,
    baseURL,
  }) => {
    await context.addCookies([
      { name: 'design-mode', value: 'design-mode-app', url: baseURL ?? 'http://localhost:3000' },
    ]);
    // Playwright's WebKit build for Linux loses the settings page once the push settings ask the
    // push API for a subscription; without the API the page offers no push, as on a browser
    // that has none
    if (test.info().project.name === 'webkit') {
      await context.addInitScript(() => {
        Reflect.deleteProperty(globalThis, 'PushManager');
      });
    }
    await signIn(context);
    await enableOfflineContent(page);
    await page.goto('/app/map');
    const search = page.getByPlaceholder('Ort oder Quartier suchen');
    await expect(search).toBeVisible({ timeout: 20_000 });

    await context.setOffline(true);
    await page.goto('/app/map', { waitUntil: 'domcontentloaded' });
    const banner = page.getByRole('status').filter({ hasText: 'Du bist offline' });
    await expect(banner).toBeVisible({ timeout: 20_000 });
    await expect(search).toBeVisible();

    const bannerBox = await banner.boundingBox();
    const searchBox = await search.boundingBox();
    expect(bannerBox).not.toBeNull();
    expect(searchBox).not.toBeNull();
    expect(searchBox?.y ?? 0).toBeGreaterThanOrEqual(
      (bannerBox?.y ?? 0) + (bannerBox?.height ?? 0),
    );
    // nothing lies over the field: a click would land on it
    await search.click({ trial: true });
  });

  test('C: "Update" in the settings downloads the edited annotation', async ({ page, context }) => {
    const server = await installFakeServer(context);
    await signIn(context);
    server.mapVersion = 'v2';
    await enableOfflineContent(page);
    await openMapShowing(page, 'v2');
    await expect
      .poll(() => persistedMapTitle(page), { timeout: 15_000 })
      .toBe(annotationTitle('v2'));

    // the editor changes the annotation again
    server.mapVersion = 'v3';

    await page.goto('/app/settings');
    await waitForServiceWorker(page);
    const updateMs = await pressUpdateAndWait(page, 90_000);
    test.info().annotations.push({ type: 'update online took', description: `${updateMs} ms` });

    // what is on the device now, read where nothing can fetch it again
    await expect
      .poll(() => persistedMapTitle(page), { timeout: 15_000 })
      .toBe(annotationTitle('v3'));
    // Leave the settings page before the connection drops: a settings page that goes offline
    // right after a download sometimes reloads itself (a same-URL navigation Chrome reports as
    // "reload") and that reload cancels the navigation to the map. It happens on this page
    // regardless of the query cache, and it is not what this test is about.
    await page.goto('/api/auth/csrf');
    await context.setOffline(true);
    await page.goto(MAP_URL, { waitUntil: 'domcontentloaded' });
    await expect(annotationHeading(page, 'v3')).toBeVisible({ timeout: 20_000 });
  });

  test('C2: "Update" pressed offline finishes and keeps what was downloaded', async ({
    page,
    context,
  }) => {
    const server = await installFakeServer(context);
    await signIn(context);
    server.mapVersion = 'v2';
    await enableOfflineContent(page);
    await openMapShowing(page, 'v2');
    await expect
      .poll(() => persistedMapTitle(page), { timeout: 15_000 })
      .toBe(annotationTitle('v2'));

    server.mapVersion = 'v3';
    await page.goto('/app/settings');
    await waitForServiceWorker(page);
    // Playwright's offline mode does not reach the requests the service worker forwards
    server.failTrpc = true;
    await context.setOffline(true);

    const updateMs = await pressUpdateAndWait(
      page,
      30_000,
      'Nicht aktualisiert. Was du schon heruntergeladen hast, bleibt da.',
    );
    test.info().annotations.push({ type: 'update offline took', description: `${updateMs} ms` });

    await expect.poll(() => persistedMapTitle(page), { timeout: 5000 }).toBe(annotationTitle('v2'));
    await page.goto(MAP_URL, { waitUntil: 'domcontentloaded' });
    await expect(annotationHeading(page, 'v2')).toBeVisible({ timeout: 20_000 });
    await expectNoErrorScreen(page);
  });

  test('D: on a connection that drops every request, map and schedule keep their content', async ({
    page,
    context,
  }) => {
    const server = await installFakeServer(context);
    await signIn(context);

    await openMapShowing(page, 'v1');
    await expect
      .poll(() => persistedMapTitle(page), { timeout: 15_000 })
      .toBe(annotationTitle('v1'));
    await page.goto('/app/schedule');
    await expect(page.getByRole('link', { name: SCHEDULE_ENTRY_TITLE })).toBeVisible({
      timeout: 20_000,
    });
    // the persister writes at most once a second
    await page.waitForTimeout(2000);
    await expect
      .poll(() => persistedMapTitle(page), { timeout: 15_000 })
      .toBe(annotationTitle('v1'));

    await agePersistedMap(page, OLDER_THAN_STALE_TIME_MS);
    server.failTrpc = true;
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    const mapStart = Date.now();
    await page.goto(MAP_URL, { waitUntil: 'domcontentloaded' });
    await expect(annotationHeading(page, 'v1')).toBeVisible({ timeout: 15_000 });
    await expectNoMapSpinner(page);
    const mapShownAfterMs = Date.now() - mapStart;
    // TanStack retries three times with backoff (1 s, 2 s, 4 s); outlast that before judging
    await page.waitForTimeout(10_000);
    await expect(annotationHeading(page, 'v1')).toBeVisible();
    await expectNoErrorScreen(page);

    await page.goto('/app/schedule', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('link', { name: SCHEDULE_ENTRY_TITLE })).toBeVisible({
      timeout: 15_000,
    });
    await page.waitForTimeout(10_000);
    await expect(page.getByRole('link', { name: SCHEDULE_ENTRY_TITLE })).toBeVisible();
    await expectNoErrorScreen(page);

    expect(pageErrors).toEqual([]);
    expect(mapShownAfterMs).toBeLessThan(15_000);
    // a build that revalidates tries (and fails) to reach the server here; one that trusts the
    // restored data does not try at all. Both have to keep showing it.
    test.info().annotations.push({
      type: 'map requests dropped',
      description: String(server.droppedMapRequests),
    });
  });
});
