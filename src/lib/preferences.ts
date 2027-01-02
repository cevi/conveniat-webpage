import { userPreferencesCollection } from '@/lib/tanstack-db';
import { z } from 'zod';

interface PreferenceDefinition<Value> {
  schema: z.ZodType<Value>;
  /** What reading returns while nothing is stored, or what is stored no longer parses. */
  fallback: Value;
  /**
   * When `flushPersonalData` removes it:
   * - `session`: whenever a session ends, also one that merely expired or was never there.
   * - `account`: on a logout, so the next person is asked again. An expired session keeps the
   *   answer, as it is nearly always the same person who logs in again.
   * - `device`: never.
   */
  scope: 'session' | 'account' | 'device';
}

const definePreference = <Value>(
  definition: PreferenceDefinition<Value>,
): PreferenceDefinition<Value> => definition;

/**
 * Every preference that has to survive an app restart. A new one is an entry here; the
 * schema guards the read, so a value an older build stored, or a hand-edited one, falls
 * back instead of reaching the UI in a shape it does not expect.
 */
const preferences = {
  /** The offline step of the onboarding was answered, with a download or without. */
  'offline-content-handled': definePreference({
    schema: z.boolean(),
    fallback: false,
    scope: 'account',
  }),
  /** The push step of the onboarding was answered, with push or without. It shows only once. */
  'push-step-answered': definePreference({
    schema: z.boolean(),
    fallback: false,
    scope: 'account',
  }),
  /** The onboarding offered the emergency number for the address book, saved or not. */
  'emergency-contact-step-answered': definePreference({
    schema: z.boolean(),
    fallback: false,
    scope: 'account',
  }),
  /** The onboarding asked for the user's own number, with an answer or without. */
  'own-number-step-answered': definePreference({
    schema: z.boolean(),
    fallback: false,
    scope: 'account',
  }),
  /**
   * The user turned native push off on this device. Whether a token exists says nothing
   * about that: the native shell has Firebase issue a new token right after deleting one,
   * and reports it on every resume.
   */
  'native-push-opted-out': definePreference({
    schema: z.boolean(),
    fallback: false,
    scope: 'device',
  }),
  /**
   * The user turned web push off on this device. A missing subscription says nothing about
   * that: the browser can drop one on its own, and an unregistered service worker takes its
   * subscription with it, both with the permission still granted. While this is unset, the
   * app subscribes such a browser again on start (`useOnboardingRecheck`).
   */
  'web-push-opted-out': definePreference({
    schema: z.boolean(),
    fallback: false,
    scope: 'device',
  }),
  /**
   * When this browser last told the server its push subscription is still in use, in
   * milliseconds since the epoch. The check-in runs at most once a day, see
   * `useOnboardingRecheck`. Personal, so the next person to log in on the device checks in at once.
   */
  'web-push-checked-in-at': definePreference({
    schema: z.number(),
    fallback: 0,
    scope: 'session',
  }),
  /**
   * The token of this phone the server last stored for the native push. While it is current, a
   * registration that fails on a bad connection does not mean that push is off. Belongs to the
   * session, because the server stores it for the user who is logged in.
   */
  'native-push-registered-token': definePreference({
    schema: z.string(),
    fallback: '',
    scope: 'session',
  }),
  /**
   * The user started the offline download, and its pages or its data are not all there yet. The
   * app goes on with it on every start until they are (`useOnboardingRecheck`). Kept when the
   * session expires, because nobody asks about the download again after the next login.
   */
  'offline-data-sync-pending': definePreference({
    schema: z.boolean(),
    fallback: false,
    scope: 'account',
  }),
  /**
   * The user switched the language, and the saved data is still in the old one. The app loads it
   * again on its next start with a connection (`useSavedContentLanguage`).
   */
  'language-switched': definePreference({
    schema: z.boolean(),
    fallback: false,
    scope: 'session',
  }),
  /**
   * What the server still has to hear about the language of the app, see `useAccountLanguage`:
   * - `unknown`: nothing was sent from here; the language counts only if the account has none.
   * - `chosen`: the user picked it, which replaces the one of the account.
   * - `saved`: nothing.
   */
  'account-language': definePreference({
    schema: z.enum(['unknown', 'chosen', 'saved']),
    fallback: 'unknown',
    scope: 'account',
  }),
  /**
   * The id of the person `saved` is about, '' while nobody. Somebody else can log in after an
   * expired session, which keeps the answers, and their account may still have no language.
   */
  'account-language-saved-for': definePreference({
    schema: z.string(),
    fallback: '',
    scope: 'account',
  }),
  /**
   * When the server sent the programme kept in `scheduleEntriesCollection`, in milliseconds
   * since the epoch, 0 while that is not known. Stays on logout, as the copy does.
   */
  'programme-fetched-at': definePreference({
    schema: z.number(),
    fallback: 0,
    scope: 'device',
  }),
  /**
   * Somebody is logged in on this device, or was until their session expired. With it, a call
   * the server refuses means that the session has ended; without it, that a guest asked for
   * something that needs a login. See `expiredSessionLink` and `LoginGate`.
   */
  'has-logged-in': definePreference({
    schema: z.boolean(),
    fallback: false,
    scope: 'session',
  }),
  /** The last queries of the site search, newest first, offered while its field is empty. */
  'recent-searches': definePreference({
    schema: z.array(z.string()),
    fallback: [] as string[],
    scope: 'session',
  }),
};

export type PreferenceKey = keyof typeof preferences;
export type PreferenceValue<Key extends PreferenceKey> =
  (typeof preferences)[Key] extends PreferenceDefinition<infer Value> ? Value : never;

/**
 * The last value read per key, returned again while the stored value is unchanged, so an
 * object preference keeps its identity across reads as `useSyncExternalStore` requires.
 */
const readCache = new Map<PreferenceKey, { stored: unknown; value: unknown }>();

/** Reads a preference, or its fallback while nothing valid is stored. */
export function readPreference<Key extends PreferenceKey>(key: Key): PreferenceValue<Key> {
  const { schema, fallback } = preferences[key] as PreferenceDefinition<PreferenceValue<Key>>;
  const stored: unknown = userPreferencesCollection.get(key)?.value;

  const cached = readCache.get(key);
  if (cached !== undefined && cached.stored === stored) {
    return cached.value as PreferenceValue<Key>;
  }

  const parsed = schema.safeParse(stored);
  const value = parsed.success ? parsed.data : fallback;
  readCache.set(key, { stored, value });
  return value;
}

/** Returns what a preference reads as before anything is stored, e.g. during server render. */
export function readPreferenceFallback<Key extends PreferenceKey>(key: Key): PreferenceValue<Key> {
  return (preferences[key] as PreferenceDefinition<PreferenceValue<Key>>).fallback;
}

/** Stores a preference. It is in localStorage by the time this returns. */
export function writePreference<Key extends PreferenceKey>(
  key: Key,
  value: PreferenceValue<Key>,
): void {
  if (userPreferencesCollection.has(key)) {
    userPreferencesCollection.update(key, (draft) => {
      draft.value = value;
    });
  } else {
    userPreferencesCollection.insert({ key, value });
  }
}

/** Calls `onChange` whenever any preference changes, in this tab or another one. */
export function subscribeToPreferences(onChange: () => void): () => void {
  const subscription = userPreferencesCollection.subscribeChanges(onChange);
  return (): void => subscription.unsubscribe();
}

/**
 * Removes the preferences whose scope has ended, and any key no longer declared above. Without
 * `isLogout` the session only expired, which keeps what belongs to the account.
 */
export function clearPersonalPreferences({ isLogout }: { isLogout: boolean }): void {
  const keys = [...userPreferencesCollection.state.keys()];
  for (const key of keys) {
    const scope = (preferences as Record<string, PreferenceDefinition<unknown> | undefined>)[key]
      ?.scope;
    if (scope === 'device' || (scope === 'account' && !isLogout)) continue;
    userPreferencesCollection.delete(key);
  }
}
