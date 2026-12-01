'use client';

import { useCallback, useState } from 'react';

const readStored = (key: string): string | undefined => {
  // rendered on the server first, where there is no storage
  if ((globalThis as { window?: unknown }).window === undefined) return undefined;
  try {
    return globalThis.localStorage.getItem(key) ?? undefined;
  } catch {
    // storage turned off, e.g. in a private window
    return undefined;
  }
};

/** A choice kept on this device. One the user may no longer make is left to the caller. */
const useRemembered = (key: string): [string | undefined, (value: string) => void] => {
  const [value, setValue] = useState(() => readStored(key));
  const remember = useCallback(
    (next: string): void => {
      setValue(next);
      try {
        globalThis.localStorage.setItem(key, next);
      } catch {
        // not remembered, still chosen
      }
    },
    [key],
  );
  return [value, remember];
};

/**
 * The Hof the user last opened on this device, so an admin of two Höfe who reloads to check an
 * upload finds the same Hof again.
 */
export const useRememberedHofId = (): ReturnType<typeof useRemembered> =>
  useRemembered('hof-dashboard:hof-id');

/** The role the user last chose on this device, for the same reason. */
export const useRememberedRole = (): ReturnType<typeof useRemembered> =>
  useRemembered('hof-dashboard:role');
