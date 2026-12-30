import { deploymentId } from '@/config/deployment-id';
import { CACHE_NAMES, PROGRAMME_SAVED_FLAG } from '@/features/service-worker/constants';
import { cachePageAndScrape } from '@/features/service-worker/offline-support/prefetch';

const PROGRAMME = '/app/schedule';

/** One save after the other, so a page that asks twice at its start does not load it twice. */
let lastSave: Promise<void> = Promise.resolve();

/** Counts logins and logouts: a page requested before one is the previous user's. */
let userChanges = 0;

async function saveUnlessCurrent(locale: string): Promise<void> {
  try {
    const version = `${deploymentId} ${locale}`;
    const status = await caches.open(CACHE_NAMES.OFFLINE_STATUS);
    const pages = await caches.open(CACHE_NAMES.PAGES);
    const savedVersion = await status.match(PROGRAMME_SAVED_FLAG);
    const isCurrent =
      (await savedVersion?.text()) === version && (await pages.match(PROGRAMME)) !== undefined;
    if (isCurrent) return;

    const userChangesBefore = userChanges;
    const isSaved = await cachePageAndScrape(PROGRAMME);
    if (!isSaved || userChanges !== userChangesBefore) return;
    await status.put(PROGRAMME_SAVED_FLAG, new Response(version));
  } catch (error) {
    // a full storage, for example; the next start tries again
    console.warn('[SW] Could not save the programme for offline use', error);
  }
}

/**
 * Keeps the page of the programme with its scripts and styles for offline use, whether or not the
 * user took the offline download. The entries themselves are in the persisted query cache, as Home
 * reads them on every start.
 *
 * A tap on the tab never stores the page: it is a navigation in the client, whose answer holds only
 * what the router lacked at that moment. So the app asks for it on every start, and the page is
 * loaded once per build, language and user. It does not count as the offline download, which the
 * app still offers.
 *
 * @param locale the language of the page that asks; the server renders the programme in the same
 */
export function saveProgramme(locale: string): Promise<void> {
  lastSave = lastSave.then(() => saveUnlessCurrent(locale));
  return lastSave;
}

/** Has the next start load the programme again: its menu depends on who is logged in. */
export async function forgetSavedProgramme(): Promise<void> {
  userChanges++;
  try {
    const status = await caches.open(CACHE_NAMES.OFFLINE_STATUS);
    await status.delete(PROGRAMME_SAVED_FLAG);
  } catch (error) {
    // must not keep a logout from finishing
    console.warn('[SW] Could not mark the saved programme as outdated', error);
  }
}
