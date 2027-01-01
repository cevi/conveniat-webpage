import { deploymentId } from '@/config/deployment-id';
import { CACHE_NAMES, SAVED_PAGE_FLAG } from '@/features/service-worker/constants';
import { cachePageAndScrape } from '@/features/service-worker/offline-support/prefetch';

/**
 * What every phone keeps, the most important first: a weak connection may end after any of them.
 * A first start can show Home before the worker runs, so it is kept here too. The offline page
 * stands in for every page that is not on the phone. The entrypoint is the page the installed app
 * opens, under the address it opens.
 */
const SAVED_PAGES = [
  '/app/emergency',
  '/app/emergency/practice',
  '/app/dashboard',
  '/~offline?app-mode=true',
  '/entrypoint?app-mode=true',
  '/app/schedule',
] as const;

/** One save after the other, so a page that asks twice at its start does not load them twice. */
let lastSave: Promise<void> = Promise.resolve();

/** Counts logins and logouts: a page requested before one is the previous user's. */
let userChanges = 0;

async function saveUnlessCurrent(
  page: string,
  locale: string,
  userChangesBefore: number,
): Promise<void> {
  if (userChanges !== userChangesBefore) return;
  try {
    const version = `${deploymentId} ${locale}`;
    const status = await caches.open(CACHE_NAMES.OFFLINE_STATUS);
    const pages = await caches.open(CACHE_NAMES.PAGES);
    const savedVersion = await status.match(SAVED_PAGE_FLAG + page);
    const isCurrent =
      (await savedVersion?.text()) === version && (await pages.match(page)) !== undefined;
    if (isCurrent) return;

    const isSaved = await cachePageAndScrape(page);
    if (!isSaved || userChanges !== userChangesBefore) return;
    await status.put(SAVED_PAGE_FLAG + page, new Response(version));
  } catch (error) {
    // a full storage, for example; the next start tries again
    console.warn(`[SW] Could not save ${page} for offline use`, error);
  }
}

/**
 * Keeps Notfall, Home, the programme, the start page and the offline page with their scripts and
 * styles for offline use, whether or not the user took the offline download. The phone numbers, the emergency cards and
 * the programme entries themselves are in the persisted query cache, see `EmergencyDataSync` and
 * Home, which read them on every start.
 *
 * A tap on a tab never stores its page: it is a navigation in the client, whose answer holds only
 * what the router lacked at that moment. So the app asks for the pages on every start, and each is
 * loaded once per build, language and user. They do not count as the offline download, which the
 * app still offers.
 *
 * @param locale the language of the page that asks; the server renders the pages in the same
 */
export function savePages(locale: string): Promise<void> {
  const userChangesBefore = userChanges;
  for (const page of SAVED_PAGES) {
    lastSave = lastSave.then(() => saveUnlessCurrent(page, locale, userChangesBefore));
  }
  return lastSave;
}

/** Has the next start load the pages again: their menu depends on who is logged in. */
export async function forgetSavedPages(): Promise<void> {
  userChanges++;
  try {
    const status = await caches.open(CACHE_NAMES.OFFLINE_STATUS);
    await Promise.all(SAVED_PAGES.map((page) => status.delete(SAVED_PAGE_FLAG + page)));
  } catch (error) {
    // must not keep a logout from finishing
    console.warn('[SW] Could not mark the saved pages as outdated', error);
  }
}
