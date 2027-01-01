import { CACHE_NAMES, cacheNamesOfAllBuilds } from '@/features/service-worker/constants';
import {
  cancelRunningDownload,
  setOfflineSupportEnabled,
} from '@/features/service-worker/offline-support/prefetch';
import { getCleanAppPath } from '@/features/service-worker/offline-support/rsc-utils';
import { noteUserChange } from '@/features/service-worker/offline-support/saved-pages';

/**
 * Pages without anything personal on them that the app needs to start offline at all: the
 * entrypoint the installed app opens, and the offline page. Nothing else caches them.
 */
const SHARED_PAGES = new Set(['/entrypoint', '/~offline']);

/**
 * Deletes what was rendered for the user who is logging out, for an explicit logout or a switch
 * to another account.
 *
 * The page and RSC caches keep server-rendered pages, and those carry personal data: the
 * settings page shows name, email, Hof and role. On a shared phone the next person saw them
 * offline, and online too whenever the network took longer than the worker's timeout. The
 * offline download is reset with them, because it was fetched with the previous user's cookie:
 * a download still running stops writing, and the next user downloads their own.
 */
export async function clearPersonalCaches(): Promise<void> {
  cancelRunningDownload();
  await noteUserChange();

  const pagesCache = await caches.open(CACHE_NAMES.PAGES);
  const pages = await pagesCache.keys();
  await Promise.all(
    pages
      .filter((request) => !SHARED_PAGES.has(getCleanAppPath(new URL(request.url).pathname)))
      .map((request) => pagesCache.delete(request)),
  );
  // a worker that is still installing has loaded pages for the same user
  const pagesOfAllBuilds = await cacheNamesOfAllBuilds('PAGES');
  const payloadsOfAllBuilds = await cacheNamesOfAllBuilds('RSC');
  for (const name of [...pagesOfAllBuilds, ...payloadsOfAllBuilds]) {
    if (name !== CACHE_NAMES.PAGES) await caches.delete(name);
  }
  // a document can be limited to some groups
  await caches.delete(CACHE_NAMES.OFFLINE_FILES);
  await setOfflineSupportEnabled(false);
}
