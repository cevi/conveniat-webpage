'use client';

import {
  CACHE_NAMES,
  cacheNamesOfAllBuilds,
  OFFLINE_ENABLED_FLAG,
} from '@/features/service-worker/constants'; // eslint-disable-line import/no-restricted-paths
import { useEffect, useState } from 'react';

/**
 * Whether the page the entrypoint hands over to is cached, so the app can start without a
 * connection.
 *
 * Counting pages is not enough: a user who declined the offline download still has the pages
 * they opened, often fewer than a handful, and was sent to the "no internet" screen even though
 * the dashboard would have rendered from the cache. The entrypoint sends everyone to the
 * dashboard, so whether that page is cached decides whether the app can start.
 */
export const hasCachedAppShell = async (pagesCache: Pick<Cache, 'keys'>): Promise<boolean> => {
  const keys = await pagesCache.keys();
  return keys.some((request) => new URL(request.url).pathname.endsWith('/app/dashboard'));
};

interface UseOnboardingStorageResult {
  hasCachedContent: boolean;
  hasDownloadedContent: boolean;
}

/** What the caches of the service worker hold, read once. */
export const useOnboardingStorage = (): UseOnboardingStorageResult => {
  const [content, setContent] = useState<UseOnboardingStorageResult>({
    hasCachedContent: false,
    hasDownloadedContent: false,
  });

  useEffect(() => {
    if (typeof caches === 'undefined') return;

    let isCancelled = false;
    const readCaches = async (): Promise<void> => {
      // those of the worker in charge, which can be of another build than this page
      const namesOfPageCaches = await cacheNamesOfAllBuilds('PAGES');
      const pageCaches = await Promise.all(namesOfPageCaches.map((name) => caches.open(name)));
      const shells = await Promise.all(pageCaches.map((cache) => hasCachedAppShell(cache)));
      const hasCachedContent = shells.includes(true);
      const statusCache = await caches.open(CACHE_NAMES.OFFLINE_STATUS);
      const hasDownloadedContent = (await statusCache.match(OFFLINE_ENABLED_FLAG)) !== undefined;
      if (!isCancelled) setContent({ hasCachedContent, hasDownloadedContent });
    };
    readCaches().catch((error: unknown) => console.warn('Failed to check cache', error));

    return (): void => {
      isCancelled = true;
    };
  }, []);

  return content;
};
