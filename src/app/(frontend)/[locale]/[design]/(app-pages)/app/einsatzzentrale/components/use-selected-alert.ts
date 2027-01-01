'use client';

import { useSyncExternalStore } from 'react';

/**
 * The parameter of the open alert. The service worker reads it from the live URL, so a push about
 * the alert that is open on this device stays silent, see `clientUrlMatchesTarget`.
 */
export const SELECTED_ALERT_PARAMETER = 'selectedChatId';

/** Set on a history entry this screen added, so back knows it returns to the list. */
const FROM_LIST_MARK = 'alertOpenedFromList';
const CHANGE_EVENT = 'alert-selection-change';

const subscribe = (onChange: () => void): (() => void) => {
  globalThis.addEventListener('popstate', onChange);
  globalThis.addEventListener(CHANGE_EVENT, onChange);
  return (): void => {
    globalThis.removeEventListener('popstate', onChange);
    globalThis.removeEventListener(CHANGE_EVENT, onChange);
  };
};

/** The open alert's id in the address, empty for none, which the server renders. */
const readSelected = (): string =>
  new URLSearchParams(globalThis.location.search).get(SELECTED_ALERT_PARAMETER) ?? '';

const urlWith = (id?: string): string => {
  const url = new URL(globalThis.location.href);
  if (id === undefined) url.searchParams.delete(SELECTED_ALERT_PARAMETER);
  else url.searchParams.set(SELECTED_ALERT_PARAMETER, id);
  return url.toString();
};

const isFromList = (): boolean =>
  (globalThis.history.state as Record<string, unknown> | null)?.[FROM_LIST_MARK] === true;

/**
 * The alert that is open, kept in the address: back closes it on a phone, a link opens it, and the
 * service worker sees it. Read from `location` rather than the router, so the offline shell of
 * the page, which the router never fills in, shows it too; undefined on the server.
 */
export const useSelectedAlert = (): {
  selectedId: string | undefined;
  /** opens an alert, as a step back to the list can undo */
  select: (id: string) => void;
  /** back to the list, the way the list opened the alert or, from a link, by replacing it */
  leave: () => void;
} => {
  const selected = useSyncExternalStore(subscribe, readSelected, () => '');
  const selectedId = selected === '' ? undefined : selected;

  const select = (id: string): void => {
    if (id === readSelected()) return;
    // Next.js copies its own state into an entry it did not make, and then follows the new address
    // a second alert replaces the first, so back leads to the list and not through each of them;
    // the replaced entry keeps its mark, so an alert opened from a link is still left in place
    if (readSelected() === '') {
      globalThis.history.pushState({ [FROM_LIST_MARK]: true }, '', urlWith(id));
    } else {
      globalThis.history.replaceState({ [FROM_LIST_MARK]: isFromList() }, '', urlWith(id));
    }
    globalThis.dispatchEvent(new Event(CHANGE_EVENT));
  };

  const leave = (): void => {
    if (readSelected() === '') return;
    if (isFromList()) {
      globalThis.history.back();
      return;
    }
    globalThis.history.replaceState({}, '', urlWith());
    globalThis.dispatchEvent(new Event(CHANGE_EVENT));
  };

  return { selectedId, select, leave };
};
