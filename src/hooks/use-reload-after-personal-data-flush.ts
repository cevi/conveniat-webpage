'use client';

import { readPersonalDataFlushedAt } from '@/lib/flush-personal-data';
import { reloadLocation } from '@/utils/assign-location';
import { useEffect } from 'react';

/**
 * Reloads a page that the browser restores from its back/forward cache after the personal data
 * was flushed, by a logout or an expired session, in this tab or another one.
 *
 * Such a page comes back as it was left, with the name, chats and settings of whoever was
 * logged in, and back in the native app or a mobile browser restores it. It is hidden at once
 * and loaded again, so it renders for the session there is now.
 */
export const useReloadAfterPersonalDataFlush = (): void => {
  useEffect(() => {
    const flushedAtLoad = readPersonalDataFlushedAt();
    const reloadIfFlushed = (event: PageTransitionEvent): void => {
      if (!event.persisted || readPersonalDataFlushedAt() === flushedAtLoad) return;
      document.documentElement.style.visibility = 'hidden';
      reloadLocation();
    };
    globalThis.addEventListener('pageshow', reloadIfFlushed);
    return (): void => {
      globalThis.removeEventListener('pageshow', reloadIfFlushed);
    };
  }, []);
};
