'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/** A form of a Hof in the address, as `#form/` and its id. */
const FORM_PREFIX = 'form/';

/** A submission in the Ressort's inbox, as `#review/` and its id. */
const REVIEW_PREFIX = 'review/';

/** A Hof's material order in the address, as `#order/`, the form and the Hof. */
const ORDER_PREFIX = 'order/';

const after = (prefix: string, tab: string): string | undefined =>
  tab.startsWith(prefix) ? tab.slice(prefix.length) : undefined;

export const formTab = (formId: string): string => `${FORM_PREFIX}${formId}`;

/** The form a tab stands for, if it stands for one. */
export const formOfTab = (tab: string): string | undefined => after(FORM_PREFIX, tab);

export const reviewTab = (submissionId: string): string => `${REVIEW_PREFIX}${submissionId}`;

/** The submission a tab stands for, if it stands for one. */
export const reviewOfTab = (tab: string): string | undefined => after(REVIEW_PREFIX, tab);

export const orderTab = (formId: string, hofId: string): string =>
  `${ORDER_PREFIX}${formId}/${hofId}`;

/** The order a tab stands for, if it stands for one. */
export const orderOfTab = (tab: string): { formId: string; hofId: string } | undefined => {
  const [formId, hofId] = after(ORDER_PREFIX, tab)?.split('/') ?? [];
  return formId === undefined || hofId === undefined ? undefined : { formId, hofId };
};

/** The tab the address names, or `initial` when it names none of them and nothing in one. */
const tabInAddress = (tabs: readonly string[], initial: string): string => {
  const named = globalThis.location.hash.slice(1);
  const known =
    tabs.includes(named) ||
    formOfTab(named) !== undefined ||
    reviewOfTab(named) !== undefined ||
    orderOfTab(named) !== undefined;
  return known ? named : initial;
};

/** How far into the dashboard a tab is, unless the caller knows better. */
const defaultDepth = (tab: string): number =>
  formOfTab(tab) === undefined && reviewOfTab(tab) === undefined ? 0 : 1;

export interface TabInAddress {
  tab: string;
  /** Opens a tab; going deeper is a history entry of its own. */
  select: (tab: string) => void;
  /** Names the tab more precisely, without a step back to what it was. */
  replace: (tab: string) => void;
  /** Goes back to where the tab was opened from, or to `fallback` after a reload. */
  back: (fallback: string) => void;
}

/**
 * The open tab, kept in the address as `#material` and the like, so a reload opens it again and
 * a link can point at it. Going deeper, such as from a list into a form, and leaving the first
 * tab are history entries of their own, so the back button returns there; moving on between tabs
 * of the same depth replaces the entry, so the next step back still leaves.
 */
export const useTabInAddress = (
  tabs: readonly string[],
  initial: string,
  depthOf: (tab: string) => number = defaultDepth,
): TabInAddress => {
  const [tab, setTab] = useState(() => {
    // rendered on the server first, where there is no address to read
    if ((globalThis as { window?: unknown }).window === undefined) return initial;
    return tabInAddress(tabs, initial);
  });
  // the entries pushed from here that are still ahead of a step back
  const pushed = useRef(0);
  // whether the first of them was pushed from the first tab, so a step back is that tab
  const fromInitial = useRef(false);

  // back and forward only change the address, so the tab follows it
  useEffect(() => {
    const follow = (): void => {
      // a step back or forward, and nothing tells which: what lies behind is unknown from here
      pushed.current = 0;
      setTab(tabInAddress(tabs, initial));
    };
    globalThis.addEventListener('popstate', follow);
    return (): void => globalThis.removeEventListener('popstate', follow);
  }, [tabs, initial]);

  const go = useCallback(
    (next: string, push: boolean): void => {
      setTab(next);
      const { pathname, search, hash } = globalThis.location;
      const target = next === initial ? '' : `#${next}`;
      // the same tab again is no step back
      if (hash === target) return;
      const url = `${pathname}${search}${target}`;
      // not the current state, which marks the entry as the router's own: only then does the
      // Next.js router copy its state over, and handles going back to it without a reload
      if (push) {
        if (pushed.current === 0) fromInitial.current = hash === '';
        pushed.current += 1;
        globalThis.history.pushState(undefined, '', url);
      } else {
        globalThis.history.replaceState(undefined, '', url);
      }
    },
    [initial],
  );
  const select = useCallback(
    (next: string): void => {
      const { hash } = globalThis.location;
      const current = hash === '' ? initial : hash.slice(1);
      // back to the first tab is the step back, not another entry of it
      if (next === initial && hash !== '' && pushed.current === 1 && fromInitial.current) {
        globalThis.history.back();
        return;
      }
      go(next, hash === '' || depthOf(next) > depthOf(current));
    },
    [depthOf, go, initial],
  );
  const replace = useCallback((next: string): void => go(next, false), [go]);
  const back = useCallback(
    (fallback: string): void => {
      if (pushed.current > 0) globalThis.history.back();
      else go(fallback, false);
    },
    [go],
  );
  return { tab, select, replace, back };
};
