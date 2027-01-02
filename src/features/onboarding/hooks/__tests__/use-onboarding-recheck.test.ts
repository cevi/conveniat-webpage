/**
 * @jest-environment jsdom
 */

import { useOnboardingRecheck } from '@/features/onboarding/hooks/use-onboarding-recheck';
import { syncAllOfflineData } from '@/lib/chat-sync';
import { ONBOARDING_COMPLETE_KEY } from '@/lib/onboarding-complete';
import type { TestTrpc } from '@/trpc/test-trpc';
import { createTestTrpc } from '@/trpc/test-trpc';
import type { Locale } from '@/types/types';
import { replaceLocation } from '@/utils/assign-location';
import { getPushSubscription } from '@/utils/push-notifications/push-manager-utils';
import {
  restoreLostPushSubscription,
  unsubscribeFromPushNotifications,
} from '@/utils/push-notifications/push-subscription';
import { ANSWERED_BY_SERVICE_WORKER_HEADER } from '@/utils/service-worker-messages';
import { IsRestoringProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement } from 'react';

// it reads the environment, which a test run does not have
jest.mock('@/utils/service-worker-utils', () => ({ registerServiceWorker: jest.fn() }));
jest.mock('@/lib/chat-sync', () => ({ syncAllOfflineData: jest.fn(() => Promise.resolve()) }));
let mockSessionUser: unknown;
const mockUpdateSession = jest.fn(() => Promise.resolve());
jest.mock('next-auth/react', () => ({
  useSession: (): unknown => ({
    data: mockSessionUser === undefined ? undefined : { user: mockSessionUser },
    update: mockUpdateSession,
  }),
}));
jest.mock('@/utils/assign-location', () => ({ replaceLocation: jest.fn() }));
jest.mock('@/utils/push-notifications/push-subscription', () => ({
  restoreLostPushSubscription: jest.fn(() => Promise.resolve(false)),
  unsubscribeFromPushNotifications: jest.fn(() => Promise.resolve()),
}));
jest.mock('@/utils/push-notifications/push-manager-utils', () => ({
  getPushSubscription: jest.fn(() => Promise.resolve()),
}));
const mockConfirmPushSubscription = jest.fn<Promise<{ confirmed: boolean }>, [unknown]>(() =>
  Promise.resolve({ confirmed: true }),
);
jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);

let server: TestTrpc;
beforeEach(() => {
  server = createTestTrpc({
    'pushTracking.confirmWebPushSubscription': mockConfirmPushSubscription,
  });
});

const renderRecheck = (locale: Locale): void => {
  renderHook(() => useOnboardingRecheck(locale), { wrapper: server.wrapper });
};

/** The preferences stored on this device, by key. */
const mockStoredPreferences = new Map<string, { key: string; value: unknown }>();
// jsdom has no IndexedDB for the collections the logout clears
jest.mock('@/lib/tanstack-db', () => ({
  starsCollection: { state: new Map(), delete: jest.fn() },
  userPreferencesCollection: {
    get state(): Map<string, unknown> {
      return mockStoredPreferences;
    },
    get: (key: string): unknown => mockStoredPreferences.get(key),
    has: (key: string): boolean => mockStoredPreferences.has(key),
    insert: (row: { key: string; value: unknown }): unknown =>
      mockStoredPreferences.set(row.key, row),
    update: (key: string, change: (draft: { key: string; value: unknown }) => void): void => {
      const draft = { key, value: undefined as unknown, ...mockStoredPreferences.get(key) };
      change(draft);
      mockStoredPreferences.set(key, draft);
    },
    delete: jest.fn(),
  },
}));

/** The session endpoint's answer; jsdom has no `Response`. */
const sessionAnswer = (body: unknown, fromWorkerCache = false): Response =>
  ({
    ok: true,
    headers: {
      has: (name: string) => fromWorkerCache && name === ANSWERED_BY_SERVICE_WORKER_HEADER,
    },
    json: () => Promise.resolve(body),
  }) as unknown as Response;

const lenaMuster = { user: { name: 'Lena Muster' }, expires: '2027-08-01T00:00:00.000Z' };

/** What the session endpoint answers for nobody. */
// next-auth answers `null`, not an empty body
const NOBODY = null;

describe('the background session check of an app started past the onboarding', () => {
  const originalFetch = globalThis.fetch;
  const replace = jest.mocked(replaceLocation);

  beforeEach(() => {
    localStorage.setItem(ONBOARDING_COMPLETE_KEY, 'true');
    replace.mockClear();
    mockUpdateSession.mockClear();
    mockSessionUser = undefined;
  });

  afterEach(() => {
    localStorage.clear();
    globalThis.fetch = originalFetch;
  });

  it('sends a user whose session expired back to the login', async () => {
    globalThis.fetch = jest.fn(() => Promise.resolve(sessionAnswer(NOBODY)));
    renderRecheck('fr');

    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith('/entrypoint?session=expired&redirectTo=%2F'),
    );
    // the next start runs the onboarding instead of skipping it
    expect(localStorage.getItem(ONBOARDING_COMPLETE_KEY)).toBeNull();
  });

  it('first lets the phone restore what it saved', async () => {
    globalThis.fetch = jest.fn(() => Promise.resolve(sessionAnswer(NOBODY)));
    let isRestoring = true;
    const { rerender } = renderHook(() => useOnboardingRecheck('fr'), {
      wrapper: ({ children }) =>
        createElement(
          server.wrapper,
          undefined,
          createElement(IsRestoringProvider, { value: isRestoring }, children),
        ),
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(replace).not.toHaveBeenCalled();

    isRestoring = false;
    rerender();
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith('/entrypoint?session=expired&redirectTo=%2F'),
    );
  });

  it('keeps a user with a valid session where they are', async () => {
    globalThis.fetch = jest.fn(() => Promise.resolve(sessionAnswer(lenaMuster)));
    renderRecheck('fr');

    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(replace).not.toHaveBeenCalled();
    expect(localStorage.getItem(ONBOARDING_COMPLETE_KEY)).toBe('true');
  });

  it('never logs anybody out on what the service worker answered from its cache', async () => {
    // on wifi without an uplink the worker answers in place of the server
    globalThis.fetch = jest.fn(() => Promise.resolve(sessionAnswer(NOBODY, true)));
    renderRecheck('fr');

    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(replace).not.toHaveBeenCalled();
    expect(localStorage.getItem(ONBOARDING_COMPLETE_KEY)).toBe('true');
  });

  it('takes the session of the server when the cached one the app started with is outdated', async () => {
    mockSessionUser = { name: 'Lena Muster', group_ids: [1] };
    const user = { name: 'Lena Muster', group_ids: [1, 2] };
    globalThis.fetch = jest.fn(() => Promise.resolve(sessionAnswer({ user })));
    renderRecheck('fr');

    await waitFor(() => expect(mockUpdateSession).toHaveBeenCalledTimes(1));
    expect(replace).not.toHaveBeenCalled();
  });

  it('does not load the session again when the server agrees with it', async () => {
    mockSessionUser = lenaMuster.user;
    globalThis.fetch = jest.fn(() => Promise.resolve(sessionAnswer(lenaMuster)));
    renderRecheck('fr');

    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mockUpdateSession).not.toHaveBeenCalled();
  });

  it('does not ask while there is no connection', () => {
    globalThis.fetch = jest.fn();
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
    renderRecheck('fr');
    expect(globalThis.fetch).not.toHaveBeenCalled();
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
  });
});

describe('the background push check of an installed web app started past the onboarding', () => {
  const restore = jest.mocked(restoreLostPushSubscription);
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    localStorage.setItem(ONBOARDING_COMPLETE_KEY, 'true');
    restore.mockClear();
    // the session check runs next to it; its answer does not matter here
    globalThis.fetch = jest.fn(() => Promise.resolve(sessionAnswer(lenaMuster)));
  });

  afterEach(() => {
    localStorage.clear();
    mockStoredPreferences.clear();
    globalThis.fetch = originalFetch;
  });

  it('restores a lost subscription in the locale of the page', () => {
    renderRecheck('fr');
    expect(restore).toHaveBeenCalledWith('fr');
  });

  it('respects a user who turned push off on this device', () => {
    mockStoredPreferences.set('web-push-opted-out', { key: 'web-push-opted-out', value: true });
    renderRecheck('fr');
    expect(restore).not.toHaveBeenCalled();
  });

  it('removes a subscription that finished after the user went on without push', async () => {
    mockStoredPreferences.set('web-push-opted-out', { key: 'web-push-opted-out', value: true });
    jest.mocked(getPushSubscription).mockResolvedValueOnce({} as PushSubscription);
    renderRecheck('fr');
    await waitFor(() => expect(unsubscribeFromPushNotifications).toHaveBeenCalled());
    expect(restore).not.toHaveBeenCalled();
  });

  it('does not bring the push step back when the permission was withdrawn', () => {
    Object.defineProperty(globalThis, 'Notification', {
      value: { permission: 'denied' },
      configurable: true,
    });
    renderRecheck('fr');
    expect(localStorage.getItem(ONBOARDING_COMPLETE_KEY)).toBe('true');
    Reflect.deleteProperty(globalThis, 'Notification');
  });

  it('takes a restore back when the user turned push off while it ran', async () => {
    restore.mockImplementationOnce(() => {
      // the user taps "off" in the settings while the subscribe is still on its way
      mockStoredPreferences.set('web-push-opted-out', { key: 'web-push-opted-out', value: true });
      return Promise.resolve(true);
    });
    renderRecheck('fr');

    await waitFor(() => expect(unsubscribeFromPushNotifications).toHaveBeenCalled());
  });

  it('waits for the onboarding, whose push step asks for itself', () => {
    localStorage.removeItem(ONBOARDING_COMPLETE_KEY);
    renderRecheck('fr');
    expect(restore).not.toHaveBeenCalled();
  });
});

/** When this device last checked in its push subscription, as stored. */
const checkedInAt = (): unknown => mockStoredPreferences.get('web-push-checked-in-at')?.value;

describe('the daily push check-in of an installed web app', () => {
  const restore = jest.mocked(restoreLostPushSubscription);
  const currentSubscription = jest.mocked(getPushSubscription);
  const originalFetch = globalThis.fetch;
  const lenasPhone = {
    endpoint: 'https://fcm.googleapis.com/fcm/send/lena',
    keys: { p256dh: 'p256dh', auth: 'auth' },
  };

  beforeEach(() => {
    localStorage.setItem(ONBOARDING_COMPLETE_KEY, 'true');
    restore.mockClear().mockResolvedValue(false);
    mockConfirmPushSubscription.mockClear();
    currentSubscription.mockResolvedValue({
      toJSON: () => lenasPhone,
    } as unknown as PushSubscription);
    globalThis.fetch = jest.fn(() => Promise.resolve(sessionAnswer(lenaMuster)));
  });

  afterEach(() => {
    localStorage.clear();
    mockStoredPreferences.clear();
    globalThis.fetch = originalFetch;
  });

  it('tells the server that a kept subscription is still in use', async () => {
    renderRecheck('de');

    await waitFor(() => expect(mockConfirmPushSubscription).toHaveBeenCalledWith(lenasPhone));
    await waitFor(() => expect(checkedInAt()).toEqual(expect.any(Number)));
  });

  it('checks in at most once a day', async () => {
    const anHourAgo = Date.now() - 60 * 60 * 1000;
    mockStoredPreferences.set('web-push-checked-in-at', {
      key: 'web-push-checked-in-at',
      value: anHourAgo,
    });
    renderRecheck('de');

    await waitFor(() => expect(restore).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mockConfirmPushSubscription).not.toHaveBeenCalled();
    expect(checkedInAt()).toBe(anHourAgo);
  });

  it('subscribes afresh when the server no longer has the subscription', async () => {
    // a send found the endpoint expired and the server dropped the row
    const unsubscribe = jest.fn(() => Promise.resolve(true));
    currentSubscription.mockResolvedValue({
      toJSON: () => lenasPhone,
      unsubscribe,
    } as unknown as PushSubscription);
    mockConfirmPushSubscription.mockResolvedValueOnce({ confirmed: false });
    renderRecheck('de');

    await waitFor(() => expect(unsubscribe).toHaveBeenCalled());
    await waitFor(() => expect(restore).toHaveBeenCalledTimes(2));
  });

  it('does not subscribe afresh for a user who turned push off meanwhile', async () => {
    const unsubscribe = jest.fn(() => Promise.resolve(true));
    currentSubscription.mockResolvedValue({
      toJSON: () => lenasPhone,
      unsubscribe,
    } as unknown as PushSubscription);
    mockConfirmPushSubscription.mockImplementationOnce(() => {
      mockStoredPreferences.set('web-push-opted-out', { key: 'web-push-opted-out', value: true });
      return Promise.resolve({ confirmed: false });
    });
    renderRecheck('de');

    await waitFor(() => expect(checkedInAt()).toEqual(expect.any(Number)));
    expect(unsubscribe).not.toHaveBeenCalled();
    expect(restore).toHaveBeenCalledTimes(1);
  });

  it('counts a restored subscription as a check-in', async () => {
    restore.mockResolvedValue(true);
    renderRecheck('de');

    await waitFor(() => expect(checkedInAt()).toEqual(expect.any(Number)));
    expect(mockConfirmPushSubscription).not.toHaveBeenCalled();
  });
});

/** Opens the app for a while, then closes it. */
const start = async (): Promise<void> => {
  const { unmount } = renderHook(() => useOnboardingRecheck('de'), { wrapper: server.wrapper });
  await jest.advanceTimersByTimeAsync(20_000);
  unmount();
};

describe('an offline download that was cut short', () => {
  const key = 'offline-data-sync-pending';
  const DONE = 'offline-status-cache-v1 /offline-enabled';
  const original = { caches: globalThis.caches, fetch: globalThis.fetch };
  let stored: Set<string>;
  /** What the pages asked the worker for. */
  let asked: { type: string }[];
  let doesWorkerFinish: boolean;

  beforeEach(() => {
    jest.useFakeTimers();
    mockStoredPreferences.clear();
    jest.mocked(syncAllOfflineData).mockReset().mockResolvedValue();
    globalThis.fetch = jest.fn(() => Promise.resolve(sessionAnswer(lenaMuster)));
    stored = new Set();
    asked = [];
    doesWorkerFinish = true;
    globalThis.caches = {
      open: (name: string) =>
        Promise.resolve({
          match: (path: string) =>
            Promise.resolve(stored.has(`${name} ${path}`) ? { ok: true } : undefined),
          delete: (path: string) => Promise.resolve(stored.delete(`${name} ${path}`)),
        }),
    } as unknown as CacheStorage;
    const serviceWorker = new EventTarget();
    const postMessage = (message: { type: string }): void => {
      asked.push(message);
      if (message.type !== 'START_OFFLINE_DOWNLOAD') return;
      if (doesWorkerFinish) stored.add(DONE);
      const type = `OFFLINE_DOWNLOAD_${doesWorkerFinish ? 'COMPLETE' : 'FAILED'}`;
      serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type } }));
    };
    Object.assign(serviceWorker, { controller: { postMessage } });
    Object.defineProperty(navigator, 'serviceWorker', { value: serviceWorker, configurable: true });
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    Reflect.deleteProperty(navigator, 'serviceWorker');
    Object.assign(globalThis, original);
  });

  const isPending = (): unknown => mockStoredPreferences.get(key)?.value;
  const pageDownloads = (): number =>
    asked.filter(({ type }) => type === 'START_OFFLINE_DOWNLOAD').length;

  it('gets its pages and its data on the next start, and then rests', async () => {
    mockStoredPreferences.set(key, { key, value: true });

    await start();
    expect(asked).toContainEqual(
      expect.objectContaining({ type: 'START_OFFLINE_DOWNLOAD', isInBackground: true }),
    );
    expect(syncAllOfflineData).toHaveBeenCalledTimes(1);
    expect(isPending()).toBe(false);

    await start();
    expect(pageDownloads()).toBe(1);
    expect(syncAllOfflineData).toHaveBeenCalledTimes(1);
  });

  it('is not forgotten when the pages fail again', async () => {
    mockStoredPreferences.set(key, { key, value: true });
    doesWorkerFinish = false;
    await start();
    expect(isPending()).toBe(true);

    doesWorkerFinish = true;
    await start();
    expect(isPending()).toBe(false);
  });

  it('loads only the data when the worker had finished the pages', async () => {
    mockStoredPreferences.set(key, { key, value: true });
    stored.add(DONE);
    jest.mocked(syncAllOfflineData).mockRejectedValueOnce(new Error('Failed to fetch'));
    await start();
    expect(isPending()).toBe(true);

    await start();
    expect(isPending()).toBe(false);
    expect(pageDownloads()).toBe(0);
  });

  it('leaves the connection to the start of the app', async () => {
    mockStoredPreferences.set(key, { key, value: true });
    renderRecheck('de');
    await jest.advanceTimersByTimeAsync(3000);
    expect(asked).toEqual([]);
    expect(syncAllOfflineData).not.toHaveBeenCalled();
  });

  it('starts nothing for a user who never asked for it', async () => {
    await start();

    expect(pageDownloads()).toBe(0);
    expect(syncAllOfflineData).not.toHaveBeenCalled();
  });
});
