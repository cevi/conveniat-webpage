import { deploymentId } from '@/config/deployment-id';
import { CACHE_NAMES, STATIC_FILES_PRUNED_FLAG } from '@/features/service-worker/constants';
import { onlyOwnBuildOpen } from '@/features/service-worker/offline-support/build-skew-reporting';
import {
  assetCacheKey,
  extractAssetUrls,
  idlePageDownloads,
} from '@/features/service-worker/offline-support/prefetch';

/** The cache keys of the static files that the cached pages and RSC payloads name. */
async function staticFilesOfCachedPages(): Promise<Set<string>> {
  const files = new Set<string>();
  for (const name of [CACHE_NAMES.PAGES, CACHE_NAMES.RSC]) {
    const cache = await caches.open(name);
    // one after the other, as all of them together are several megabytes of text
    for (const key of await cache.keys()) {
      const page = await cache.match(key, { ignoreVary: true });
      if (!page) continue;
      for (const url of extractAssetUrls(await page.text())) files.add(assetCacheKey(url));
    }
  }
  return files;
}

async function pruneOncePerBuild(): Promise<void> {
  const status = await caches.open(CACHE_NAMES.OFFLINE_STATUS);
  const prunedBy = await status.match(STATIC_FILES_PRUNED_FLAG);
  if ((await prunedBy?.text()) === deploymentId) return;

  const downloadsBefore = idlePageDownloads();
  if (downloadsBefore === undefined) return;

  const usedFiles = await staticFilesOfCachedPages();
  const assets = await caches.open(CACHE_NAMES.OFFLINE_ASSETS);
  const kept = new Set<string>();
  const stored = await assets.keys();
  const unused = stored.filter((request) => {
    const path = new URL(request.url).pathname;
    if (!path.startsWith('/_next/static/')) return false;
    // a second copy is the same file under another build's `?dpl=`
    if (!usedFiles.has(path) || kept.has(path)) return true;
    kept.add(path);
    return false;
  });

  // Last, so that nothing changed while the pages were read: a page may have opened, and a
  // download may have counted on a file that is about to go.
  if (!(await onlyOwnBuildOpen()) || idlePageDownloads() !== downloadsBefore) return;
  await Promise.all(unused.map((request) => assets.delete(request)));
  await status.put(STATIC_FILES_PRUNED_FLAG, new Response(deploymentId));
  console.log(`[SW] Pruned ${unused.length} static files no cached page uses`);
}

/**
 * Deletes the files under `/_next/static/` in the offline assets that nothing needs any more,
 * once per build. Call it when a page reports its build.
 *
 * Two things can still need a file of an earlier build:
 *
 * - A cached page of that build, which is what the user sees offline until the page is downloaded
 *   again. Every file a cached page or RSC payload names stays.
 * - An open page of that build, whose own copy in the page cache may be of the new build already.
 *   It can load a chunk until it reloads, and the precache has dropped that chunk. So nothing is
 *   deleted before every open page has reported this worker's build. Right after an update that
 *   is rarely so, as the pages reported to the previous worker. The next start of the app is
 *   when it happens, and until then the phone keeps the files of both builds.
 *
 * The current build loses nothing: the precache holds all of its scripts and stylesheets.
 *
 * Limits: a tab left open on an old build, or an open admin page, which reports no build,
 * postpones the pruning. A page the browser has frozen for the back button is not among the open
 * pages; it gets a pruned chunk from the network. Fonts stay, because only the stylesheets name
 * some of them, and so do the runtime caches for scripts and stylesheets.
 */
export async function pruneUnusedStaticFiles(): Promise<void> {
  try {
    if (await onlyOwnBuildOpen()) await pruneOncePerBuild();
  } catch (error) {
    console.warn('[SW] Could not prune the static files', error);
  }
}
