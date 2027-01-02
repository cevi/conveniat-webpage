'use client';

import { clearUnsentChatData } from '@/lib/chat-local-storage';
import { clearAllFormDrafts } from '@/lib/form-draft-storage';
import { PERSONAL_QUERY_CACHE_KEY, withKeyvalStore } from '@/lib/idb-keyval-store';
import { forgetOnboardingComplete } from '@/lib/onboarding-complete';
import { clearPersonalPreferences } from '@/lib/preferences';
import { reminderChangesCollection, starsCollection } from '@/lib/tanstack-db';
import { closeAllNotifications } from '@/utils/close-notifications';
import { ServiceWorkerMessages } from '@/utils/service-worker-messages';

/**
 * Storage keys used by @tanstack/react-query-persist-client to persist
 * the query cache across page reloads. Contains a mix of personal and
 * non-personal data so we wipe it entirely on logout.
 */
const PERSISTED_QUERY_CACHE_KEY = 'conveniat-query-cache';

/** Legacy localStorage key for starred items (pre-TanStack DB migration). */
const LEGACY_STARS_KEY = 'starredItems';

/**
 * `localStorage` key holding when personal data was last flushed. A page the browser keeps in
 * its back/forward cache still shows what it showed before the flush, see
 * `useReloadAfterPersonalDataFlush`.
 */
const PERSONAL_DATA_FLUSHED_AT_KEY = 'personal-data-flushed-at';

/** When personal data was last flushed on this device, or `undefined` if it never was. */
export const readPersonalDataFlushedAt = (): string | undefined => {
  try {
    return localStorage.getItem(PERSONAL_DATA_FLUSHED_AT_KEY) ?? undefined;
  } catch {
    return undefined;
  }
};

/** Records that every personal answer received until now belongs to a session that has ended. */
export const markPersonalDataFlushed = (): void => {
  try {
    localStorage.setItem(PERSONAL_DATA_FLUSHED_AT_KEY, String(Date.now()));
  } catch {
    // without storage a restored page cannot tell, and keeps what it showed
  }
};

/**
 * Flush all client-side personal data.
 *
 * Should be called **before** `signOut()` so that storage writes
 * happen synchronously while the page is still alive.
 *
 * What gets cleared:
 * - Persisted TanStack Query cache in localStorage (`conveniat-query-cache`) and IndexedDB (`conveniat-query-cache-idb`)
 * - Cached NextAuth session in Service Worker cache (`next-auth-session-cache`)
 * - With `clearCachedPages`, the service worker's cached pages and RSC payloads, which hold
 *   pages rendered for the user, together with the offline download made with their cookie
 * - TanStack DB `stars` collection (personal starred items)
 * - Preferences whose scope has ended, see `clearPersonalPreferences`; the answers given in the
 *   onboarding go only with `clearCachedPages`
 * - With `clearCachedPages`, the answers of forms not sent yet, see `form-draft-storage.ts`
 * - The record that the onboarding is done, so the next start runs it again
 * - Legacy `starredItems` localStorage key
 * - Unsent chat messages and drafts, and reminders switched but not sent yet, unless
 *   `keepUnsentChatMessages` is set
 *
 * It also records when it ran, so pages restored from the back/forward cache reload.
 * - With `clearCachedPages`, every notification shown, in the browser and in the native app
 *
 * What is preserved:
 * - The public queries in IndexedDB, like the programme, see `isPublicQuery`
 * - Preferences scoped to the `device`, like a push opt-out
 *
 * An expired session (a 401) keeps the unsent chat messages: the user did not choose to
 * leave, and dropping their queue would lose what they wrote. The same goes for a reminder they
 * switched. Both carry the id of their sender, so nobody else logging in on the phone sends them.
 *
 * `clearCachedPages` is for an explicit logout or a switch to another account. The other
 * callers, an expired session and skipping the login, keep the pages: the same person nearly
 * always logs in again, and who skips the login may have downloaded them as a guest.
 */
export function flushPersonalData({
  keepUnsentChatMessages = false,
  clearCachedPages = false,
}: { keepUnsentChatMessages?: boolean; clearCachedPages?: boolean } = {}): void {
  // 1. Remove persisted TanStack Query cache (mixed personal / public data) from localStorage.
  try {
    localStorage.removeItem(PERSISTED_QUERY_CACHE_KEY);
    localStorage.removeItem(PERSONAL_QUERY_CACHE_KEY);
  } catch {
    // localStorage may be unavailable (e.g. private browsing quota exceeded)
  }

  // Clear IndexedDB query cache. Not awaited: this runs while the page is on its way to
  // `/entrypoint`, and a store we cannot reach has nothing left to wipe anyway.
  void withKeyvalStore('readwrite', (store) => {
    store.delete(PERSONAL_QUERY_CACHE_KEY);
  });

  forgetOnboardingComplete();

  // The notifications show the leaving person's messages. An expired session keeps them: the
  // person did not leave, and they are still theirs. So are the answers in a form they fill in.
  if (clearCachedPages) {
    void closeAllNotifications();
    clearAllFormDrafts();
  }

  // Clear Service Worker NextAuth session cache
  if (typeof globalThis !== 'undefined' && 'caches' in globalThis) {
    void globalThis.caches.delete('next-auth-session-cache').catch(() => {});
  }
  if (
    typeof globalThis !== 'undefined' &&
    'navigator' in globalThis &&
    'serviceWorker' in globalThis.navigator
  ) {
    const { serviceWorker } = globalThis.navigator;
    serviceWorker.controller?.postMessage({ type: 'CLEAR_AUTH_CACHE' });
    if (clearCachedPages) {
      // A page loaded with a hard reload has no controller, but the worker still serves the
      // cached pages on the next load, so fall back to the registration's active worker.
      const message = { type: ServiceWorkerMessages.CLEAR_PERSONAL_CACHES };
      if (serviceWorker.controller) {
        serviceWorker.controller.postMessage(message);
      } else {
        void serviceWorker
          .getRegistration()
          .then((registration) => registration?.active?.postMessage(message))
          .catch(() => {});
      }
    }
  }

  // 2. Clear personal TanStack DB collections.
  try {
    const starsItems = [...starsCollection.state.values()];
    for (const item of starsItems) {
      starsCollection.delete(item.id);
    }
    localStorage.removeItem('tanstack-db-stars');
  } catch {
    // Collection may not be initialised yet — safe to ignore.
  }

  try {
    // The offline download goes with the cached pages, so the next person is offered it again.
    clearPersonalPreferences({ isLogout: clearCachedPages });
  } catch {
    // Collection may not be initialised yet — safe to ignore.
  }

  // 3. Remove legacy localStorage key (pre-migration starred items).
  try {
    localStorage.removeItem(LEGACY_STARS_KEY);
  } catch {
    // Ignore — same reason as above.
  }

  // 4. Unsent chat messages, drafts and reminders.
  if (!keepUnsentChatMessages) {
    clearUnsentChatData();
    try {
      for (const key of reminderChangesCollection.state.keys()) {
        reminderChangesCollection.delete(key);
      }
      localStorage.removeItem('tanstack-db-reminder-changes');
    } catch {
      // Collection may not be initialised yet — safe to ignore.
    }
  }

  markPersonalDataFlushed();
}
