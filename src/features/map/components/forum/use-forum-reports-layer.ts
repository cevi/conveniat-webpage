'use client';

import { useAuthStatus } from '@/hooks/use-auth-status';
import { useTRPC } from '@/trpc/client';
import type { Locale } from '@/types/types';
import { useSyncExternalStore } from 'react';

import { useQuery } from '@tanstack/react-query';

const LAYER_STORAGE_KEY = 'conveniat:map-forum-layer';

const listeners = new Set<() => void>();
const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** What this visit set, which wins over what the device remembers. */
let shownThisVisit: boolean | undefined;

// storage can be blocked, in a private window for one; the choice then lasts for the visit
const readRemembered = (): boolean => {
  try {
    return localStorage.getItem(LAYER_STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
};

const isShown = (): boolean => shownThisVisit ?? readRemembered();
const isShownOnServer = (): boolean => false;

/**
 * Shows or hides the forum's reports on the map. With `remember` the device keeps the choice for
 * the next visit; a link to a report shows them for this one only.
 */
export const setForumReportsShown = (shown: boolean, { remember }: { remember: boolean }): void => {
  shownThisVisit = shown;
  if (remember) {
    try {
      localStorage.setItem(LAYER_STORAGE_KEY, shown ? 'on' : 'off');
    } catch {
      // nothing to remember it in, see `readRemembered`
    }
  }
  for (const listener of listeners) listener();
};

/** Whether the map shows the forum's reports: only once the user, or a link, asked for them. */
export const useForumReportsShown = (): boolean =>
  useSyncExternalStore(subscribe, isShown, isShownOnServer);

/** Whether the forum is on for this deployment and the user can use it: signed in. */
export const useForumAvailable = (locale: Locale): boolean => {
  const trpc = useTRPC();
  const status = useAuthStatus();
  const { data } = useQuery(trpc.appContent.getDashboardConfig.queryOptions({ locale }));
  return status === 'authenticated' && data?.featureFlags.forumEnabled !== false;
};
