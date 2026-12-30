import { useEffect, useRef } from 'react';

/**
 * A hook to manage a single search parameter in the URL with conditional history synchronization.
 * It uses pushState only when transitioning from no value to having a value,
 * and replaceState for all subsequent changes.
 *
 * Next.js keeps a page that was left and shows it again with its old value, while the address
 * may already name a new one. Then the address wins, and no history entry is added.
 */
export const useQueryState = (
  key: string,
  value: string | undefined,
  onChange: (newValue: string | undefined) => void,
  enabled: boolean = true,
): void => {
  /** The value of the last sync; the same one again means the page is only shown again. */
  const syncedValue = useRef<{ value: string | undefined }>(undefined);

  // Effect 1: Read initial value from URL on mount
  useEffect(() => {
    if (!enabled) return;

    const url = new URL(globalThis.location.href);
    const initialValue = url.searchParams.get(key);
    if (initialValue !== null && initialValue !== '') {
      onChange(initialValue);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]); // Run once on mount if enabled

  // Effect 2: Sync value to URL
  useEffect(() => {
    if (!enabled) return;

    const url = new URL(globalThis.location.href);
    const currentValue = url.searchParams.get(key);
    const newValue = value;
    const isShownAgain = syncedValue.current !== undefined && syncedValue.current.value === value;
    syncedValue.current = { value };

    // an absent parameter is `null` here and `undefined` in the value: both mean none. Unequal,
    // they rewrote an unchanged address on every mount, which cancelled a tab tapped meanwhile.
    if ((newValue ?? '') === (currentValue ?? '')) return;

    // the effect above has just read the new value, and it arrives with the next render
    if (isShownAgain && currentValue !== null && currentValue !== '') return;

    if (newValue !== undefined && newValue !== '') {
      url.searchParams.set(key, newValue);
    } else {
      url.searchParams.delete(key);
    }

    const isNewSelection =
      (currentValue === null || currentValue === '') && newValue !== undefined && newValue !== '';

    if (isNewSelection && !isShownAgain) {
      globalThis.history.pushState({}, '', url.toString());
    } else {
      globalThis.history.replaceState({}, '', url.toString());
    }
  }, [key, value, enabled]);

  // Effect 3: Handle browser back/forward navigation
  useEffect(() => {
    if (!enabled) return;

    const handlePopState = (): void => {
      const url = new URL(globalThis.location.href);
      const currentValue = url.searchParams.get(key);
      onChange(currentValue ?? undefined);
    };

    globalThis.addEventListener('popstate', handlePopState);
    return (): void => globalThis.removeEventListener('popstate', handlePopState);
  }, [key, onChange, enabled]);
};
