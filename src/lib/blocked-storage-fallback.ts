let isFallbackActive = false;

/** A `Storage` that lives only as long as the tab. */
const createTabStorage = (): Storage => {
  const entries = new Map<string, string>();
  return {
    get length(): number {
      return entries.size;
    },
    key: (index: number): string | null => [...entries.keys()][index] ?? null,
    getItem: (key: string): string | null => entries.get(String(key)) ?? null,
    setItem: (key: string, value: string): void => {
      entries.set(String(key), String(value));
    },
    removeItem: (key: string): void => {
      entries.delete(String(key));
    },
    clear: (): void => {
      entries.clear();
    },
  };
};

/** Whether the browser lets the page use this storage. Firefox hands out `null` when it is off. */
const isStorageUsable = (target: Window, name: 'localStorage' | 'sessionStorage'): boolean => {
  try {
    return (target[name] as Storage | null) !== null;
  } catch {
    return false;
  }
};

/** Whether opening a `BroadcastChannel` throws, as Firefox does where it blocks site data. */
const isBroadcastChannelBlocked = (target: Window): boolean => {
  const { BroadcastChannel: Channel } = target as Window & {
    BroadcastChannel?: typeof BroadcastChannel;
  };
  if (Channel === undefined) return false;
  try {
    new Channel('storage-probe').close();
    return false;
  } catch {
    return true;
  }
};

/**
 * Gives `localStorage` and `sessionStorage` a stand-in for the tab when the browser blocks them.
 *
 * A browser set to block cookies and site data for the site (a setting in Chrome, Edge, Brave and
 * Firefox) throws a `SecurityError` on merely reading `window.localStorage` or
 * `window.sessionStorage`. Our code and our libraries, TanStack DB among them, read them
 * unguarded, and the first module to do so at load time took the whole page down with it. Run
 * this before any of them: a person who blocks storage then keeps stars, preferences and drafts
 * for the tab only.
 *
 * Firefox blocks `BroadcastChannel` along with them, and the session provider of next-auth opens
 * one on every page. It does without where there is none, so a blocked one is taken away.
 *
 * @param target - The window whose storages to check, the global one in the browser.
 */
export const installBlockedStorageFallback = (target: Window): void => {
  for (const name of ['localStorage', 'sessionStorage'] as const) {
    if (isStorageUsable(target, name)) continue;
    Object.defineProperty(target, name, { value: createTabStorage(), configurable: true });
    isFallbackActive = true;
  }
  if (isBroadcastChannelBlocked(target)) {
    Object.defineProperty(target, 'BroadcastChannel', { value: undefined, configurable: true });
  }
};

/**
 * Whether this page runs on the stand-in, because the browser blocked `localStorage` or
 * `sessionStorage`. PostHog carries it on every event, see `registerPostHogSuperProperties`.
 *
 * @returns True once `installBlockedStorageFallback` replaced either storage.
 */
export const isStorageFallbackActive = (): boolean => isFallbackActive;
