import { deploymentId } from '@/config/deployment-id';
import {
  CACHE_NAMES,
  cacheNamesOfAllBuilds,
  OFFLINE_ENABLED_FLAG,
  RELEASE_PAGES_USER_FLAG,
  TIMEOUTS,
  USER_CHANGE_FLAG,
} from '@/features/service-worker/constants';
import { offlinePages } from '@/features/service-worker/offline-support/offline-pages';
import {
  pagesOfDownload,
  replaceSavedPages,
} from '@/features/service-worker/offline-support/prefetch';
import { getCleanAppPath } from '@/features/service-worker/offline-support/rsc-utils';
import {
  confirmSavedPages,
  SAVED_PAGES,
} from '@/features/service-worker/offline-support/saved-pages';
import { CacheExpiration, type Serwist } from 'serwist';

/**
 * A release as a whole: the worker of a new build loads the pages this phone keeps while it
 * installs, next to its scripts, and takes over only with both. Until then, and when that fails,
 * the previous worker goes on with its own pages and scripts. So offline, a page never lacks a
 * script, also one it loads later like the map, and a connection that drops in the middle of an
 * update takes nothing away.
 */

const NEXT_STATIC_PATH = '/_next/static/';

/** Pages loaded at a time; the previous build is in use meanwhile. */
const CONCURRENCY = TIMEOUTS.BACKGROUND_PREFETCH_CONCURRENCY;

/**
 * How often a page that came from another build is asked for again, and the wait before it. While a
 * release rolls out, each request may reach a server of either build.
 */
const ATTEMPTS = 5;
const ATTEMPT_INTERVAL_MS = 1000;
/** A page that took this long to fail did so because of the network, which had its retries. */
const QUICK_FAILURE_MS = 5000;

const userOfNow = async (): Promise<string> => {
  const status = await caches.open(CACHE_NAMES.OFFLINE_STATUS);
  const lastChange = await status.match(USER_CHANGE_FLAG);
  return `${deploymentId} ${(await lastChange?.text()) ?? ''}`;
};

const userOfReleasePages = async (): Promise<string | undefined> => {
  const status = await caches.open(CACHE_NAMES.OFFLINE_STATUS);
  const flag = await status.match(RELEASE_PAGES_USER_FLAG);
  return flag?.text();
};

const deleteOwnPages = async (): Promise<void> => {
  await Promise.all([caches.delete(CACHE_NAMES.PAGES), caches.delete(CACHE_NAMES.RSC)]);
};

/**
 * The pages to bring along. With the offline download these are all of its pages. Otherwise the
 * pages of the app that are on the phone, which the installed app always keeps some of. Visited
 * pages of the website are not among them: they are gone with a release.
 */
async function pagesToBringAlong(previousCaches: string[]): Promise<string[]> {
  const status = await caches.open(CACHE_NAMES.OFFLINE_STATUS);
  if ((await status.match(OFFLINE_ENABLED_FLAG)) !== undefined) {
    return [...(await pagesOfDownload())];
  }

  const onPhone = new Set<string>();
  for (const name of previousCaches) {
    const cache = await caches.open(name);
    for (const { url } of await cache.keys()) {
      const { pathname, search } = new URL(url);
      onPhone.add(pathname + search);
      // whatever its language and query, a page of the app is saved once
      const appPath = getCleanAppPath(pathname);
      if (appPath.startsWith('/app/')) onPhone.add(appPath);
    }
  }
  const pagesOfApp = new Set<string>([...SAVED_PAGES, ...offlinePages]);
  pagesOfApp.delete('/');
  return [...pagesOfApp].filter((page) => onPhone.has(page));
}

/** Loads a page with its files, unless an earlier attempt to install has done so. */
async function bringAlong(page: string): Promise<boolean> {
  const pages = await caches.open(CACHE_NAMES.PAGES);
  if ((await pages.match(page)) !== undefined) return true;
  for (let attempt = 1; ; attempt++) {
    const startedAt = Date.now();
    if (await replaceSavedPages([page], () => true)) return true;
    if (attempt === ATTEMPTS || Date.now() - startedAt > QUICK_FAILURE_MS) return false;
    await new Promise((resolve) => setTimeout(resolve, ATTEMPT_INTERVAL_MS));
  }
}

/** Loads pages a few at a time, and starts no further one once `isOver`. Names the missing ones. */
async function bringAllAlong(pages: string[], isOver: () => boolean): Promise<string[]> {
  const waiting = [...pages];
  const missing: string[] = [];
  const next = async (): Promise<void> => {
    for (let page = waiting.shift(); page !== undefined; page = waiting.shift()) {
      if (isOver() || !(await bringAlong(page))) missing.push(page);
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, next));
  return missing;
}

/**
 * Loads the pages this phone keeps in the build of this worker. Call it while the worker installs,
 * after its scripts are there. On a phone with nothing of an earlier build it does nothing.
 *
 * The pages nobody may miss are Notfall, Home, the programme, the start page and the offline
 * page. Any other one may be left out: a broken page would keep every phone on the old build.
 * `completeDownloadOfRelease` tries again for a phone with the offline download.
 *
 * @throws when one of the former is missing, or somebody logged in or out meanwhile. The browser
 *   then drops this worker and tries again on a later visit, which goes on where this one ended.
 */
export async function loadReleasePages(): Promise<void> {
  const allCaches = await cacheNamesOfAllBuilds('PAGES');
  const previousCaches = allCaches.filter((name) => name !== CACHE_NAMES.PAGES);
  if (previousCaches.length === 0) return;

  const user = await userOfNow();
  if ((await userOfReleasePages()) !== user) {
    await deleteOwnPages();
    const status = await caches.open(CACHE_NAMES.OFFLINE_STATUS);
    await status.put(RELEASE_PAGES_USER_FLAG, new Response(user));
  }

  const pages = await pagesToBringAlong(previousCaches);
  const needed = new Set<string>(SAVED_PAGES);
  const missing = await bringAllAlong(
    pages.filter((page) => needed.has(page)),
    () => false,
  );
  if (missing.length > 0) throw new Error(`Missing in the new build: ${missing.join(', ')}`);

  const deadline = Date.now() + TIMEOUTS.INSTALL_OTHER_PAGES;
  const leftOut = await bringAllAlong(
    pages.filter((page) => !needed.has(page)),
    () => Date.now() > deadline,
  );
  if (leftOut.length > 0) console.warn(`[SW] Left out of the update: ${leftOut.join(', ')}`);

  if ((await userOfNow()) !== user) throw new Error('Somebody logged in or out meanwhile');
}

/**
 * Puts the scripts and styles of the previous build aside, which its worker holds in the precache
 * until this one takes over and empties it. A page that stays open needs them for what it loads
 * later. They are gone with the next release. Call it while the worker installs.
 */
export async function keepPreviousBuildFiles(serwist: Serwist): Promise<void> {
  const ownFiles = new Set(serwist.getUrlsToPrecacheKeys().values());
  const precache = await caches.open(serwist.precacheStrategy.cacheName);
  const kept = await caches.open(CACHE_NAMES.PREVIOUS_BUILD_FILES);
  for (const key of await precache.keys()) {
    const { pathname } = new URL(key.url);
    if (ownFiles.has(key.url) || !pathname.startsWith(NEXT_STATIC_PATH)) continue;
    const file = await precache.match(key);
    if (file) await kept.put(pathname, file);
  }
}

/** Makes the pages loaded by `loadReleasePages` the ones in use. Call it when the worker activates. */
export async function adoptReleasePages(): Promise<void> {
  const user = await userOfReleasePages();
  if (user === undefined) return;
  // a logout after they were loaded
  await (user === (await userOfNow()) ? confirmSavedPages() : deleteOwnPages());
  const status = await caches.open(CACHE_NAMES.OFFLINE_STATUS);
  await status.delete(RELEASE_PAGES_USER_FLAG);
}

/**
 * Deletes the scripts and styles among the files of the offline download: the precache has them.
 * They are left from workers that kept them there.
 */
export async function deleteDownloadedScripts(): Promise<void> {
  const assets = await caches.open(CACHE_NAMES.OFFLINE_ASSETS);
  for (const key of await assets.keys()) {
    if (new URL(key.url).pathname.startsWith(NEXT_STATIC_PATH)) await assets.delete(key);
  }
}

/**
 * Deletes what the `ExpirationPlugin` noted about the saved pages of other builds. It keeps the age
 * of each page in a database of its own, which deleting their cache leaves behind.
 */
export async function forgetPageAges(): Promise<void> {
  const names = await cacheNamesOfAllBuilds('PAGES');
  try {
    for (const name of names) {
      if (name === CACHE_NAMES.PAGES) continue;
      await new CacheExpiration(name, { maxEntries: 1 }).delete();
    }
  } catch (error) {
    console.warn('[SW] Could not delete the age of old pages', error);
  }
}
