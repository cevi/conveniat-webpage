'use client';

import { useSyncExternalStore } from 'react';

const noop = (): void => {};
const subscribeToNothing = (): (() => void) => noop;

/**
 * False on the server and while React hydrates its HTML, true from then on and at once in what is
 * rendered later.
 *
 * For what must match the server's HTML while hydrating. A visible `<Activity>` has to: when the
 * HTML lacks it, React does not render the page anew as after any other mismatch, it retries
 * without end and freezes the page. The server sends nothing for a hidden Activity.
 */
export const useIsHydrated = (): boolean =>
  useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );
