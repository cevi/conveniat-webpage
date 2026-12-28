'use client';

import Cookies from 'js-cookie';
import { useState, useSyncExternalStore } from 'react';

const COOKIE = 'concept-intro-seen';
const DAYS = 365;

// nothing tells about a cookie that changes, and only this page sets it
const unsubscribe = (): void => {};
const subscribe = (): (() => void) => unsubscribe;
const hasSeen = (): boolean => Cookies.get(COOKIE) !== undefined;

/** Whether the introduction shows: by itself on the first concept page a browser opens. */
export const useIntro = (): { isOpen: boolean; open: () => void; close: () => void } => {
  // the server does not know the browser, and an introduction must not flash up for who knows it
  const isKnown = useSyncExternalStore(subscribe, hasSeen, () => true);
  const [choice, setChoice] = useState<boolean>();
  return {
    isOpen: choice ?? !isKnown,
    open: (): void => setChoice(true),
    close: (): void => {
      Cookies.set(COOKIE, '1', { expires: DAYS, sameSite: 'lax' });
      setChoice(false);
    },
  };
};
