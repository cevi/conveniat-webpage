'use client';

import { loadNextPageFully } from '@/hooks/use-full-load-after-release';
import { isDownloadDone } from '@/hooks/use-offline-download';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { syncAllOfflineData } from '@/lib/chat-sync';
import { readPreference, writePreference } from '@/lib/preferences';
import type { TrpcQueries } from '@/trpc/client';
import { useTRPC } from '@/trpc/client';
import type { Locale } from '@/types/types';
import { Cookie } from '@/types/types';
import { ServiceWorkerMessages } from '@/utils/service-worker-messages';
import { useIsRestoring, useQueryClient } from '@tanstack/react-query';
import Cookies from 'js-cookie';
import { useEffect } from 'react';

/** How long the page on screen has the network to itself, and a second switch may still follow. */
const SETTLE_MS = 3000;

/** Loads the data again that was saved in the language before the switch. */
const reloadSavedData = async (queries: TrpcQueries): Promise<void> => {
  if (!readPreference('language-switched')) return;
  // without a download there is only what the screens keep, and they load it when they show it
  if (!(await isDownloadDone())) {
    writePreference('language-switched', false);
    return;
  }
  // stays until all of it is there, so the next start goes on when this one is cut short
  writePreference('offline-data-sync-pending', true);
  await syncAllOfflineData(queries);
  if (navigator.onLine) writePreference('offline-data-sync-pending', false);
};

/**
 * Brings what is saved for offline use into the language the reader chose, in the background of
 * every start with a connection: the pages the service worker keeps, and after a switch the data.
 * An interrupted run leaves the old language readable and is finished by the next one.
 *
 * A switch without a connection can only show the saved page again. Once the network is back, the
 * next page is loaded from the server, in the language chosen.
 */
export const useSavedContentLanguage = (pageLocale: Locale): void => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const isOnline = useOnlineStatus();
  // what is saved comes back only when the cache is restored, and has to be there to be outdated
  const isRestoring = useIsRestoring();

  useEffect(() => {
    if (!isOnline || isRestoring) return;
    if (readPreference('language-switched')) {
      void queryClient.invalidateQueries(trpc.pathFilter());
    }

    const timer = setTimeout(() => {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.controller?.postMessage({
          type: ServiceWorkerMessages.KEEP_PAGES_IN_LANGUAGE,
          locale: Cookies.get(Cookie.LOCALE_COOKIE),
        });
      }
      reloadSavedData({ trpc, queryClient }).catch((error: unknown) =>
        console.warn('Failed to load the saved data in the new language', error),
      );
    }, SETTLE_MS);
    return (): void => clearTimeout(timer);
  }, [isOnline, isRestoring, trpc, queryClient]);

  useEffect(() => {
    // only these follow the language chosen, any other page has the one of its address
    if (!globalThis.location.pathname.startsWith('/app/')) return;
    const chosen = Cookies.get(Cookie.LOCALE_COOKIE);
    if (!isOnline || chosen === undefined || chosen === pageLocale) return;
    return loadNextPageFully();
  }, [isOnline, pageLocale]);
};
