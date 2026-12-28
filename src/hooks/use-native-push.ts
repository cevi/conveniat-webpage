'use client';
import { useAuthStatus } from '@/hooks/use-auth-status';
import { usePreference } from '@/hooks/use-preference';
import { usePushNavigation } from '@/hooks/use-push-navigation';
import type { NotificationType } from '@/lib/notification-type';
import { forgetOnboardingComplete } from '@/lib/onboarding-complete';
import { readPreference, writePreference } from '@/lib/preferences';
import { useOptionalTrpcQueries, useTRPC } from '@/trpc/client';
import { Cookie } from '@/types/types';
import { isCookieTrue } from '@/utils/cookie-utils';
import {
  type ConversationMessage,
  type NativeShowNotificationRequest,
  notifyForegroundMessage,
} from '@/utils/foreground-notifications';
import { refreshChatOfPush } from '@/utils/push-query-refresher';
import { chatIdOfTarget, resolvePushTarget } from '@/utils/push-target';
import { reloadPage } from '@/utils/reload-page';
import { isNativeAppWebView } from '@/utils/standalone-check';
import Cookies from 'js-cookie';
import { useEffect, useRef, useState } from 'react';

import { useMutation } from '@tanstack/react-query';

export type NativePushStatus = 'granted' | 'denied' | 'prompt' | 'unknown';

/**
 * How long to wait after the initial getStatus() before concluding that the
 * native bridge is not delivering events back to the page.
 */
const BRIDGE_RECOVERY_TIMEOUT_MS = 5000;
/** Minimum time between recovery reload attempts (guards against reload loops). */
const BRIDGE_RECOVERY_RETRY_INTERVAL_MS = 10 * 60 * 1000;
const BRIDGE_RECOVERY_ATTEMPT_STORAGE_KEY = 'native_push_bridge_recovery_at';

declare global {
  var AppWebViewNativePush:
    | {
        getStatus: () => void;
        requestPermission: () => void;
        deleteToken: () => void;
        openSettings: () => void;
        /**
         * Renders a system notification while the app is in the foreground.
         * Only available on native app builds that implement the
         * `native-push-show-notification` bridge command; feature-detect before calling.
         */
        showNotification?: (request: NativeShowNotificationRequest) => void;
        /**
         * Closes the shown notifications whose tag is one of `tags` or starts with one of
         * `tagPrefixes`, background pushes included. Missing on app builds before
         * November 2026; feature-detect before calling.
         */
        closeNotifications?: (filter: { tags?: string[]; tagPrefixes?: string[] }) => void;
        /** Closes every notification of the app. Missing on the same older builds. */
        closeAllNotifications?: () => void;
        /**
         * Bridge protocol of the app. From 2 on the app keeps its latest events in `events`
         * for a page that attaches its listener late. Missing on older app builds.
         */
        protocol?: number;
        events?: { id?: string; type?: string; payload?: unknown }[];
      }
    | undefined;
}

/**
 * Interface wrapper for AppWebViewNativePush global object to encapsulate bridge calls.
 */
const nativePushBridge = {
  isSupported: (): boolean =>
    typeof globalThis !== 'undefined' && globalThis.AppWebViewNativePush !== undefined,
  getStatus: (): void => {
    const bridge = globalThis.AppWebViewNativePush as Record<string, unknown> | undefined;
    if (!bridge) return;
    switch (true) {
      case typeof bridge['getStatus'] === 'function': {
        (bridge['getStatus'] as () => void)();
        break;
      }
      case typeof bridge['checkStatus'] === 'function': {
        (bridge['checkStatus'] as () => void)();
        break;
      }
      case typeof bridge['getStatusAsync'] === 'function': {
        void (bridge['getStatusAsync'] as () => Promise<void>)();
        break;
      }
    }
  },
  requestPermission: (): void => {
    const bridge = globalThis.AppWebViewNativePush as Record<string, unknown> | undefined;
    if (!bridge) return;
    if (typeof bridge['requestPermission'] === 'function')
      (bridge['requestPermission'] as () => void)();
    if (typeof bridge['requestPermissions'] === 'function')
      (bridge['requestPermissions'] as () => void)();
    if (typeof bridge['requestPushPermission'] === 'function')
      (bridge['requestPushPermission'] as () => void)();
    if (typeof bridge['requestNotificationPermission'] === 'function')
      (bridge['requestNotificationPermission'] as () => void)();
    if (typeof bridge['promptPermission'] === 'function')
      (bridge['promptPermission'] as () => void)();
  },
  deleteToken: (): void => {
    const bridge = globalThis.AppWebViewNativePush as Record<string, unknown> | undefined;
    if (!bridge) return;
    switch (true) {
      case typeof bridge['deleteToken'] === 'function': {
        (bridge['deleteToken'] as () => void)();
        break;
      }
      case typeof bridge['unregister'] === 'function': {
        (bridge['unregister'] as () => void)();
        break;
      }
      case typeof bridge['removeToken'] === 'function': {
        (bridge['removeToken'] as () => void)();
        break;
      }
    }
  },
  openSettings: (): void => {
    const bridge = globalThis.AppWebViewNativePush as Record<string, unknown> | undefined;
    if (!bridge) return;
    switch (true) {
      case typeof bridge['openSettings'] === 'function': {
        (bridge['openSettings'] as () => void)();
        break;
      }
      case typeof bridge['openNotificationSettings'] === 'function': {
        (bridge['openNotificationSettings'] as () => void)();
        break;
      }
    }
  },
};

interface NativePushEventDetail {
  type?: string;
  payload?: Record<string, unknown>;
}

export function extractTargetUrl(payload: Record<string, unknown>): string | undefined {
  const notificationObject = payload['notification'] as Record<string, unknown> | undefined;
  const apsObject = (payload['aps'] ?? notificationObject?.['aps']) as
    Record<string, unknown> | undefined;
  const alertObject = (apsObject?.['alert'] ?? notificationObject?.['alert']) as
    Record<string, unknown> | undefined;
  const userInfoObject = (payload['userInfo'] ?? notificationObject?.['userInfo']) as
    Record<string, unknown> | undefined;

  const candidates: (Record<string, unknown> | undefined)[] = [
    payload,
    payload['data'] as Record<string, unknown> | undefined,
    notificationObject,
    notificationObject?.['data'] as Record<string, unknown> | undefined,
    apsObject,
    alertObject,
    userInfoObject,
  ];

  // First pass: Check for explicit chatId across all candidates
  for (const object_ of candidates) {
    if (!object_ || typeof object_ !== 'object') continue;

    const chatId: unknown = object_['chatId'];
    if (typeof chatId === 'string' && chatId.trim() !== '') {
      return `/app/chat/${chatId.trim()}`;
    }
    if (typeof chatId === 'number') {
      return `/app/chat/${String(chatId)}`;
    }
  }

  // Second pass: Check for explicit URL / path properties
  for (const object_ of candidates) {
    if (!object_ || typeof object_ !== 'object') continue;

    for (const key of ['redirectTo', 'url', 'path', 'link', 'target']) {
      const val: unknown = object_[key];
      if (typeof val === 'string' && val.trim() !== '') {
        return val.trim();
      }
    }
  }

  return undefined;
}

export function extractNotificationTitleAndBody(payload: Record<string, unknown>): {
  title: string;
  body: string;
} {
  const notificationObject = payload['notification'] as Record<string, unknown> | undefined;
  const dataObject = payload['data'] as Record<string, unknown> | undefined;
  const apsObject = (payload['aps'] ?? notificationObject?.['aps']) as
    Record<string, unknown> | undefined;
  const alertObject = (apsObject?.['alert'] ?? notificationObject?.['alert']) as
    Record<string, unknown> | undefined;
  const userInfoObject = (payload['userInfo'] ?? notificationObject?.['userInfo']) as
    Record<string, unknown> | undefined;

  const candidates: (Record<string, unknown> | undefined)[] = [
    payload,
    dataObject,
    notificationObject,
    notificationObject?.['data'] as Record<string, unknown> | undefined,
    apsObject,
    alertObject,
    userInfoObject,
  ];

  let title = 'Neue Nachricht';
  let body = '';

  for (const object_ of candidates) {
    if (!object_ || typeof object_ !== 'object') continue;

    const titleValue = object_['title'];
    if (typeof titleValue === 'string' && titleValue.trim() !== '') {
      title = titleValue.trim();
      break;
    }
  }

  for (const object_ of candidates) {
    if (!object_ || typeof object_ !== 'object') continue;

    for (const key of ['body', 'message', 'content', 'text']) {
      const value = object_[key];
      if (typeof value === 'string' && value.trim() !== '') {
        body = value.trim();
        break;
      }
    }
    if (body !== '') break;
  }

  return { title, body };
}

/**
 * Extracts the id identifying the underlying chat message so that the same
 * message delivered over FCM and over SSE is only surfaced once.
 *
 * The `data` blocks are searched before the top level on purpose: the native
 * shell normalises a Firebase message to `{ messageId, ..., data }`, where the
 * top-level `messageId` is Firebase's own per-delivery id and only
 * `data.messageId` is the chat message id that SSE also reports. Reading the
 * top level first would produce a key SSE can never match, and the message would
 * be surfaced twice.
 *
 * Falls back to the push log id, which is at least unique per notification.
 */
export function extractMessageIdentifier(payload: Record<string, unknown>): string | undefined {
  return findPayloadString(payload, ['messageId', 'notificationId']);
}

/**
 * Extracts the push log id the server put into the FCM `data` payload, which is what
 * delivery and interaction tracking key on.
 */
export function extractNotificationLogId(payload: Record<string, unknown>): string | undefined {
  return findPayloadString(payload, ['notificationId']);
}

/**
 * Returns the first non-empty string found under one of `keys`, trying each key across
 * all the places the native shell may have put the FCM data before moving to the next.
 */
function findPayloadString(
  payload: Record<string, unknown>,
  keys: readonly string[],
): string | undefined {
  const notificationObject = payload['notification'] as Record<string, unknown> | undefined;
  const apsObject = (payload['aps'] ?? notificationObject?.['aps']) as
    Record<string, unknown> | undefined;

  const candidates: (Record<string, unknown> | undefined)[] = [
    payload['data'] as Record<string, unknown> | undefined,
    notificationObject?.['data'] as Record<string, unknown> | undefined,
    (payload['userInfo'] ?? notificationObject?.['userInfo']) as
      Record<string, unknown> | undefined,
    apsObject,
    notificationObject,
    payload,
  ];

  for (const key of keys) {
    for (const object_ of candidates) {
      if (!object_ || typeof object_ !== 'object') continue;

      const value: unknown = object_[key];
      if (typeof value === 'string' && value.trim() !== '') {
        return value.trim();
      }
    }
  }

  return undefined;
}

/**
 * Reads the tag and the stacking the server put into the FCM `data` payload, so a foreground
 * push is shown under the same tag as the one the OS renders in the background.
 */
export function extractNotificationGrouping(payload: Record<string, unknown>): {
  tag?: string;
  stack?: boolean;
} {
  const tag = findPayloadString(payload, ['tag']);
  if (tag === undefined) return {};
  return { tag, ...(findPayloadString(payload, ['stack']) === 'true' && { stack: true }) };
}

/**
 * Reads the message apart from its sender, which the server sends to the Android app that
 * draws a chat's notification itself, so a foreground push lands in the same conversation.
 */
export function extractConversationMessage(payload: Record<string, unknown>): {
  conversation?: ConversationMessage;
} {
  const text = findPayloadString(payload, ['text']);
  if (text === undefined) return {};
  const senderName = findPayloadString(payload, ['senderName']);
  const isGroup = findPayloadString(payload, ['isGroup']);
  return {
    conversation: {
      text,
      ...(senderName !== undefined && { senderName }),
      ...(isGroup !== undefined && { isGroup: isGroup === 'true' }),
    },
  };
}

/**
 * Reads the `notificationType` the server put into the FCM `data` payload.
 *
 * Only relevant while the app is in the foreground: Firebase hands the message to
 * the shell instead of rendering it, so the channel the server named on the message
 * is never used and the WebView has to pass the type back down through
 * `showNotification`. iOS and Android nest the payload differently, hence the
 * candidate list - it deliberately omits `aps`, which `sendFcmNotification` never
 * writes this key into; move the key there and this stops finding it.
 */
export function extractNotificationType(payload: Record<string, unknown>): NotificationType {
  const notificationObject = payload['notification'] as Record<string, unknown> | undefined;

  const candidates: (Record<string, unknown> | undefined)[] = [
    payload['data'] as Record<string, unknown> | undefined,
    notificationObject?.['data'] as Record<string, unknown> | undefined,
    (payload['userInfo'] ?? notificationObject?.['userInfo']) as
      Record<string, unknown> | undefined,
    notificationObject,
    payload,
  ];

  for (const object_ of candidates) {
    if (!object_ || typeof object_ !== 'object') continue;
    if (object_['notificationType'] === 'emergency') return 'emergency';
  }

  return 'default';
}

/**
 * Records a tap on a push in PostHog, so what people do after opening one shows up in
 * their session. The push log row records the same tap, but it cannot show what happened
 * next.
 */
function capturePushOpened(properties: {
  channel: 'native';
  notification_type: NotificationType;
  target: 'chat' | 'other';
}): void {
  void import('posthog-js')
    .then(({ default: posthog }) => posthog.capture('push_notification_opened', properties))
    .catch((error: unknown) => console.error('Failed to load posthog-js', error));
}

export interface NativePushLogEntry {
  id: string;
  timestamp: string;
  message: string;
  data?: unknown;
}

/**
 * Events of the app that were handled. Kept outside the hook, because the app keeps an event in
 * `AppWebViewNativePush.events` after it was handled: the hook reads that buffer again when it
 * mounts or its effect runs again, and must not open a notification a second time. Only the
 * buffer is checked against it.
 */
const handledEventIds = new Set<string>();

export function useNativePush(): {
  isNativeApp: boolean;
  status: NativePushStatus;
  hasToken: boolean;
  isRegisteredOnBackend: boolean;
  /** The server refused or missed this phone's token and never stored it, so no push arrives. */
  hasRegistrationFailed: boolean;
  isUnauthenticated: boolean;
  /** The user turned push off on this device. Kept across restarts, logouts and new tokens. */
  isOptedOut: boolean;
  requestPermission: () => void;
  deleteToken: () => void;
  openSettings: () => void;
  logs: NativePushLogEntry[];
  lastError: string | undefined;
} {
  const trpc = useTRPC();
  const { navigateToPushTarget, resumePendingPushNavigation } = usePushNavigation();
  const trpcQueries = useOptionalTrpcQueries();
  const [isNativeApp, setIsNativeApp] = useState(false);
  const [status, setStatus] = useState<NativePushStatus>('unknown');
  const [hasToken, setHasToken] = useState(false);
  const [isRegisteredOnBackend, setIsRegisteredOnBackend] = useState(false);
  const [hasRegistrationFailed, setHasRegistrationFailed] = useState(false);
  const [isUnauthenticated, setIsUnauthenticated] = useState(false);
  const [logs, setLogs] = useState<NativePushLogEntry[]>([]);
  const [lastError, setLastError] = useState<string | undefined>();
  const rollbackTimeoutReference = useRef<NodeJS.Timeout | undefined>(undefined);
  const hasReceivedBridgeEventReference = useRef(false);
  /**
   * Token this device has already registered, and the one currently in flight. The
   * bridge re-emits `native-push-token` several times per permission change - three
   * times in the same millisecond is normal - and every emission used to fire its own
   * `registerDevice`. Batched together they race server-side over the same row, most
   * of them lose, and the user sees "registration failed" for a subscription that was
   * in fact stored. One registration per token is all the backend ever needed.
   */
  const registeredTokenReference = useRef<string | undefined>(undefined);
  const registrationInFlightReference = useRef<string | undefined>(undefined);
  /**
   * Whether the system showed notifications at the last registration of
   * `registeredTokenReference`. A change, turned off or on in the phone's settings, is new
   * information about the same token and is registered again.
   */
  const registeredNotificationsEnabledReference = useRef<boolean | undefined>(undefined);
  /** Token already removed from the backend because it arrived while push is opted out. */
  const optedOutTokenReference = useRef<string | undefined>(undefined);
  /** What the latest token event without a session still has to tell the backend after a login. */
  const heldTokenUpdateReference = useRef<(() => void) | undefined>(undefined);
  const hasSessionReference = useRef(false);
  const isOptedOut = usePreference('native-push-opted-out');
  const authStatus = useAuthStatus();

  const addLog = (message: string, data?: unknown): void => {
    const time = new Date().toLocaleTimeString('en-GB', { hour12: false });
    const entry: NativePushLogEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: time,
      message,
      data,
    };
    setLogs((previous) => [...previous.slice(-49), entry]);
  };

  const { mutateAsync: registerDevice } = useMutation(
    trpc.nativePush.registerDevice.mutationOptions(),
  );
  const { mutateAsync: unregisterDevice } = useMutation(
    trpc.nativePush.unregisterDevice.mutationOptions(),
  );
  const { mutate: markInteracted } = useMutation(
    trpc.pushTracking.markInteracted.mutationOptions(),
  );
  const { mutate: markDelivered } = useMutation(trpc.pushTracking.markDelivered.mutationOptions());

  useEffect(() => {
    const isNative = isNativeAppWebView();
    const isBridgeReady = nativePushBridge.isSupported();

    console.log(
      '[NativePush:PWA] hook mounted: isNative =',
      isNative,
      '| bridgeReady =',
      isBridgeReady,
    );

    const initTimeoutId = setTimeout(() => {
      setIsNativeApp(isNative && isBridgeReady);
      addLog(`Hook mounted: isNative=${String(isNative)}, bridgeReady=${String(isBridgeReady)}`);
      addLog('Requesting initial status via getStatus()');
    }, 0);

    if (!isNative) return (): void => clearTimeout(initTimeoutId);

    const handleRegisterDevice = async (
      token: string,
      platform: 'ios' | 'android',
      rendersChatNotifications: boolean,
      notificationsEnabled: boolean,
    ): Promise<void> => {
      // A repeat emission for a token that is already registered, or one whose call is
      // still open, carries no new information - it only adds a competitor for the same
      // row. A failed attempt clears both, so a genuine retry still gets through.
      if (
        registeredTokenReference.current === token &&
        registeredNotificationsEnabledReference.current === notificationsEnabled
      ) {
        console.log('[NativePush:PWA] registerDevice: token already registered, skipping');
        return;
      }
      if (registrationInFlightReference.current === token) {
        console.log('[NativePush:PWA] registerDevice: registration already in flight, skipping');
        return;
      }
      registrationInFlightReference.current = token;
      setHasRegistrationFailed(false);

      try {
        console.log(
          '[NativePush:PWA] calling registerDevice: platform =',
          platform,
          '| notificationsEnabled =',
          notificationsEnabled,
        );
        addLog(
          `Calling registerDevice: platform=${platform}, notificationsEnabled=${String(notificationsEnabled)}`,
        );
        const { getOrCreateDeviceId } = await import('@/utils/device-id');
        const deviceId = getOrCreateDeviceId();
        const result = await registerDevice({
          token,
          platform,
          deviceId,
          rendersChatNotifications,
          notificationsEnabled,
        });
        // A replica still on the previous release answers without `isStored`; it stored the row.
        const isStored = (result as { isStored?: boolean }).isStored !== false;
        registeredTokenReference.current = token;
        registeredNotificationsEnabledReference.current = notificationsEnabled;
        // A phone with notifications off and no subscription yet gets none; it registers
        // once they are on.
        if (isStored) writePreference('native-push-registered-token', token);
        console.log('[NativePush:PWA] registerDevice: success, stored =', isStored);
        addLog(`registerDevice: success, stored=${String(isStored)}`);
        setIsRegisteredOnBackend(isStored);
        setIsUnauthenticated(false);
        setLastError(undefined);
      } catch (error: unknown) {
        // Only this token's failure says anything about this token. A registration for
        // a token that has since been rotated away must not clear the record of the
        // newer one, or a repeat emission of it would register a second time.
        if (registeredTokenReference.current === token) {
          registeredTokenReference.current = undefined;
        }
        const errorMessage = error instanceof Error ? error.message : String(error);
        console.error('[NativePush:PWA] registerDevice: failed', error);
        addLog(`registerDevice failed: ${errorMessage}`, error);
        setIsRegisteredOnBackend(false);
        setHasRegistrationFailed(readPreference('native-push-registered-token') !== token);

        const isAuthError =
          errorMessage.toLowerCase().includes('user not authenticated') ||
          errorMessage.toLowerCase().includes('user not found') ||
          errorMessage.toLowerCase().includes('forbidden') ||
          errorMessage.toLowerCase().includes('unauthorized');

        if (isAuthError) {
          setIsUnauthenticated(true);
          setLastError(undefined);
        } else {
          setLastError(`registerDevice error: ${errorMessage}`);
        }

        if (error instanceof Error) {
          try {
            const { default: ph } = await import('posthog-js');
            ph.capture('native_push_register_error', { error: error.message });
          } catch (importError) {
            console.error('Failed to load posthog-js', importError);
          }
        }
      } finally {
        // Clear the slot only if it is still ours. Two registrations for different
        // tokens can overlap, and the first to settle would otherwise release the
        // marker the second is still relying on.
        if (registrationInFlightReference.current === token) {
          registrationInFlightReference.current = undefined;
        }
      }
    };

    // A subscription belongs to an account, and without a session the server answers 401,
    // which signs out and sends the page to the login step: a guest, or the page right after a
    // logout. The update waits for a session instead. An expired session reaches the login
    // step through `useOnboardingRecheck`, which asks the server itself.
    const updateSubscription = (update: () => void): void => {
      if (hasSessionReference.current) {
        update();
      } else {
        heldTokenUpdateReference.current = update;
      }
    };

    const handleUnregisterDevice = async (
      token: string,
      platform: 'ios' | 'android',
    ): Promise<void> => {
      // The token is on its way out, so let a later registration of the same token
      // through instead of treating it as already registered.
      if (registeredTokenReference.current === token) {
        registeredTokenReference.current = undefined;
      }
      if (readPreference('native-push-registered-token') === token) {
        writePreference('native-push-registered-token', '');
      }

      try {
        console.log('[NativePush:PWA] calling unregisterDevice: platform =', platform);
        addLog(`Calling unregisterDevice: platform=${platform}`);
        await unregisterDevice({ token, platform });
        console.log('[NativePush:PWA] unregisterDevice: success');
        addLog(`unregisterDevice: success`);
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        console.error('[NativePush:PWA] unregisterDevice: failed', error);
        addLog(`unregisterDevice failed: ${errorMessage}`);
      }
    };

    // The same handler is attached to both `globalThis` and `document` below, because
    // the native side is not consistent about where it dispatches. An event that
    // bubbles from `document` to the window therefore arrives twice - same Event
    // object, so it can be recognised and dropped rather than handled again.
    const handledEvents = new WeakSet<Event>();

    const handleNativeEvent = (event: Event): void => {
      if (handledEvents.has(event)) return;
      handledEvents.add(event);

      const eventId = (event as CustomEvent<{ id?: unknown } | null | undefined>).detail?.id;
      if (typeof eventId === 'string') handledEventIds.add(eventId);

      hasReceivedBridgeEventReference.current = true;
      const customEvent = event as CustomEvent<NativePushEventDetail | null | undefined>;
      const detail = customEvent.detail ?? {};
      const type = detail.type;
      const payload = detail.payload ?? {};

      console.log('[NativePush:PWA] event received:', type);
      addLog(`Event received: ${type ?? 'unknown'}`, payload);

      switch (type) {
        case 'native-push-ready': {
          console.log('[NativePush:PWA] bridge ready, requesting status');
          setIsNativeApp(true);
          nativePushBridge.getStatus();
          break;
        }
        case 'native-push-status': {
          const statusValue = payload['authorizationLabel'] ?? payload['status'];
          if (typeof statusValue === 'string') {
            const tokenValue = payload['token'];
            const hasTokenValue =
              payload['hasToken'] === undefined
                ? typeof tokenValue === 'string' && tokenValue !== ''
                : payload['hasToken'] === true || payload['hasToken'] === 'true';
            console.log(
              '[NativePush:PWA] status update: authLabel =',
              statusValue,
              '| hasToken =',
              hasTokenValue,
            );

            let normalizedStatus: NativePushStatus = 'unknown';
            switch (statusValue) {
              case 'authorized':
              case 'granted':
              case 'provisional': {
                normalizedStatus = 'granted';
                break;
              }
              case 'denied': {
                normalizedStatus = 'denied';
                break;
              }
              case 'not-determined':
              case 'prompt': {
                normalizedStatus = 'prompt';
                break;
              }
            }

            setStatus(normalizedStatus);
            setHasToken(hasTokenValue);
            setLastError(undefined);
          }
          break;
        }
        case 'native-push-token': {
          const token = payload['token'];
          const platform = payload['platform'];
          // Android builds that draw a chat's notification themselves say so with the token;
          // the server then sends them chat messages as data, see `push-transport`.
          const rendersChatNotifications = payload['rendersChatNotifications'] === true;
          // Whether the phone's settings let the app's notifications through. App builds that
          // read the token only while they did leave it out.
          const notificationsEnabled = payload['notificationsEnabled'] !== false;
          console.log('[NativePush:PWA] token received: platform =', platform);
          if (typeof token === 'string' && typeof platform === 'string') {
            // The native shell has Firebase issue a new token right after deleting one and
            // reports it on every resume, so a token turning up is no sign the user wants
            // push. While they opted out it is not registered, and removed from the backend
            // once in case an earlier build or a failed delete left it there.
            updateSubscription(() => {
              if (readPreference('native-push-opted-out')) {
                if (optedOutTokenReference.current !== token) {
                  optedOutTokenReference.current = token;
                  void handleUnregisterDevice(token, platform as 'ios' | 'android');
                }
                return;
              }
              optedOutTokenReference.current = undefined;
              // Notifications off and no subscription of this token to update: Android hands out
              // a token before the user was ever asked, and a subscription nothing is sent to
              // helps nobody. It registers once they are on.
              if (
                !notificationsEnabled &&
                readPreference('native-push-registered-token') !== token
              ) {
                console.log(
                  '[NativePush:PWA] notifications off for an unregistered token, skipping',
                );
                return;
              }
              void handleRegisterDevice(
                token,
                platform as 'ios' | 'android',
                rendersChatNotifications,
                notificationsEnabled,
              );
            });
            // A token does not say that push is allowed: Android issues one without permission. The
            // status the app sends along does.
            setStatus((previous) => {
              if (previous !== 'unknown') return previous;
              return notificationsEnabled ? 'granted' : 'denied';
            });
            setHasToken(true);
            setLastError(undefined);
          }
          break;
        }
        case 'native-push-token-deleted': {
          if (rollbackTimeoutReference.current) {
            clearTimeout(rollbackTimeoutReference.current);
            rollbackTimeoutReference.current = undefined;
          }
          const token = payload['token'];
          const platform = payload['platform'];
          console.log('[NativePush:PWA] token deleted: platform =', platform);
          if (typeof token === 'string' && typeof platform === 'string') {
            updateSubscription(() => {
              void handleUnregisterDevice(token, platform as 'ios' | 'android');
            });
          }
          setHasToken(false);
          setStatus('prompt');
          setLastError(undefined);
          break;
        }

        case 'native-push-open': {
          const targetPath = resolvePushTarget(extractTargetUrl(payload));

          const targetChatId = chatIdOfTarget(targetPath);
          refreshChatOfPush(trpcQueries, targetChatId);

          // Native pushes never reach the service worker, whose click handler tracks
          // taps on web pushes, so the tap is recorded here.
          const notificationLogId = extractNotificationLogId(payload);
          if (notificationLogId !== undefined) {
            markInteracted({ id: notificationLogId, type: 'CLICK' });
          }
          capturePushOpened({
            channel: 'native',
            notification_type: extractNotificationType(payload),
            target: targetChatId === undefined ? 'other' : 'chat',
          });

          console.log('[NativePush:PWA] notification opened, navigating to:', targetPath);
          navigateToPushTarget(targetPath);
          break;
        }
        case 'native-push-received':
        case 'native-push-message':
        case 'push-received':
        case 'notification': {
          const rawUrl = extractTargetUrl(payload);
          const targetChatId = rawUrl === undefined ? undefined : chatIdOfTarget(rawUrl);
          // The id of the message the push announces, read from the push's data payload:
          // the top-level `messageId` of a normalised Firebase message is Firebase's own.
          const chatMessageId = extractMessageIdentifier(payload);

          console.log(
            `[Chat][FCM] Foreground push message received (chat: ${targetChatId ?? 'unknown'}).`,
          );

          // The only receipt a native push can report: in the background the OS renders it
          // without running any app code.
          const receivedLogId = extractNotificationLogId(payload);
          if (receivedLogId !== undefined) {
            markDelivered({ id: receivedLogId });
          }

          // Refresh query cache in background, unless the stream already cached the message.
          refreshChatOfPush(trpcQueries, targetChatId, chatMessageId);

          const { title: notificationTitle, body: notificationBody } =
            extractNotificationTitleAndBody(payload);

          let targetPath = resolvePushTarget(rawUrl);
          if (
            targetPath === '/app/dashboard' &&
            typeof targetChatId === 'string' &&
            targetChatId.trim() !== ''
          ) {
            targetPath = `/app/chat/${targetChatId.trim()}`;
          }

          // Firebase never renders a notification while the app is in the
          // foreground, so the WebView has to surface it. `notifyForegroundMessage`
          // owns the "is the user already looking at this chat?" decision and
          // de-duplicates against the same message arriving over SSE.
          notifyForegroundMessage({
            chatId: targetChatId,
            messageId: chatMessageId,
            title: notificationTitle,
            body: notificationBody,
            targetPath,
            notificationType: extractNotificationType(payload),
            ...extractNotificationGrouping(payload),
            ...extractConversationMessage(payload),
          });
          break;
        }
        case 'native-push-error': {
          const rawError = payload['error'];
          const errorDetail =
            typeof rawError === 'string'
              ? rawError
              : JSON.stringify(rawError ?? 'Unknown native bridge error');
          console.error('[NativePush:PWA] bridge error:', payload['error']);
          addLog(`Bridge error: ${errorDetail}`);
          setLastError(errorDetail);
          setStatus((previous) => (previous === 'unknown' ? 'prompt' : previous));
          if (rollbackTimeoutReference.current) {
            clearTimeout(rollbackTimeoutReference.current);
            rollbackTimeoutReference.current = undefined;
          }
          break;
        }
      }
    };

    const handleAppResume = (): void => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        resumePendingPushNavigation();
        if (nativePushBridge.isSupported()) {
          console.log('[NativePush:PWA] app resumed, requesting updated status');
          nativePushBridge.getStatus();
        }
      }
    };

    resumePendingPushNavigation();

    globalThis.addEventListener('app-webview-native-push-event', handleNativeEvent);
    if (typeof document !== 'undefined') {
      document.addEventListener('app-webview-native-push-event', handleNativeEvent);
    }
    globalThis.addEventListener('visibilitychange', handleAppResume);
    globalThis.addEventListener('focus', handleAppResume);
    globalThis.addEventListener('pageshow', handleAppResume);

    // Events the app dispatched before any listener existed. The app adds an event to the buffer
    // and dispatches it in one go, so what is in here cannot arrive live any more.
    const bridge = globalThis.AppWebViewNativePush;
    if (bridge?.protocol !== undefined && bridge.protocol >= 2 && Array.isArray(bridge.events)) {
      for (const { id, type, payload } of bridge.events) {
        if (id === undefined || handledEventIds.has(id)) continue;
        handleNativeEvent(
          new CustomEvent('app-webview-native-push-event', { detail: { id, type, payload } }),
        );
      }
    }

    nativePushBridge.getStatus();

    const statusTimeoutId = setTimeout(() => {
      setStatus((previous) => {
        if (previous === 'unknown') {
          console.log('[NativePush:PWA] status timeout: assuming prompt');
          return 'prompt';
        }
        return previous;
      });
    }, 4000);

    // Older app builds stop injecting bridge events once a client-side
    // navigation marks the WebView "not ready" (fixed natively in
    // konekta-app#35): commands still reach the native side, but every
    // response is queued indefinitely. Only a real page load flushes that
    // queue, so if the bridge object exists but no event arrives, reload once.
    const bridgeRecoveryTimeoutId = setTimeout(() => {
      if (hasReceivedBridgeEventReference.current || !nativePushBridge.isSupported()) return;

      let lastAttempt = 0;
      try {
        const rawLastAttempt = sessionStorage.getItem(BRIDGE_RECOVERY_ATTEMPT_STORAGE_KEY);
        lastAttempt = rawLastAttempt === null ? 0 : Number(rawLastAttempt);
        if (Number.isNaN(lastAttempt)) lastAttempt = 0;
      } catch {
        // Without storage we cannot rate-limit the reload, so skip recovery.
        return;
      }

      if (Date.now() - lastAttempt < BRIDGE_RECOVERY_RETRY_INTERVAL_MS) {
        addLog('Bridge unresponsive, but recovery reload was already attempted recently');
        return;
      }

      try {
        sessionStorage.setItem(BRIDGE_RECOVERY_ATTEMPT_STORAGE_KEY, String(Date.now()));
      } catch {
        return;
      }

      console.warn('[NativePush:PWA] no bridge event received, reloading to restore bridge');
      addLog('No bridge event received, reloading page to restore native bridge');
      reloadPage();
    }, BRIDGE_RECOVERY_TIMEOUT_MS);

    return (): void => {
      clearTimeout(initTimeoutId);
      clearTimeout(statusTimeoutId);
      clearTimeout(bridgeRecoveryTimeoutId);
      if (rollbackTimeoutReference.current) {
        clearTimeout(rollbackTimeoutReference.current);
      }
      globalThis.removeEventListener('app-webview-native-push-event', handleNativeEvent);
      if (typeof document !== 'undefined') {
        document.removeEventListener('app-webview-native-push-event', handleNativeEvent);
      }
      globalThis.removeEventListener('visibilitychange', handleAppResume);
      globalThis.removeEventListener('focus', handleAppResume);
      globalThis.removeEventListener('pageshow', handleAppResume);
    };
  }, [
    navigateToPushTarget,
    resumePendingPushNavigation,
    registerDevice,
    unregisterDevice,
    markInteracted,
    markDelivered,
    trpcQueries,
  ]);

  // Whoever has a session gets the held token update and is no guest any more.
  useEffect(() => {
    hasSessionReference.current = authStatus === 'authenticated';
    if (authStatus !== 'authenticated') return;
    // A guest was never asked for push, so the next start runs the onboarding for that step.
    if (isCookieTrue(Cookie.HAS_SKIPPED_AUTH)) forgetOnboardingComplete();
    Cookies.remove(Cookie.HAS_SKIPPED_AUTH);
    heldTokenUpdateReference.current?.();
    heldTokenUpdateReference.current = undefined;
  }, [authStatus]);

  const requestPermission = (): void => {
    writePreference('native-push-opted-out', false);
    addLog('requestPermission() called');
    setLastError(undefined);
    if (isNativeApp || nativePushBridge.isSupported()) {
      console.log('[NativePush:PWA] requestPermission called');
      nativePushBridge.requestPermission();
      setTimeout(() => nativePushBridge.getStatus(), 500);
      setTimeout(() => nativePushBridge.getStatus(), 1500);
      setTimeout(() => nativePushBridge.getStatus(), 3000);
    }

    if (
      typeof globalThis !== 'undefined' &&
      'Notification' in globalThis &&
      typeof globalThis.Notification.requestPermission === 'function'
    ) {
      addLog('Triggering Notification.requestPermission() fallback');
      void globalThis.Notification.requestPermission()
        .then((permission) => {
          addLog(`Notification.requestPermission() result: ${permission}`);
          if (permission === 'granted') {
            setStatus('granted');
            if (nativePushBridge.isSupported()) {
              nativePushBridge.getStatus();
            }
          } else if (permission === 'denied') {
            setStatus('denied');
          }
        })
        .catch((error: unknown) => {
          addLog(`Notification.requestPermission error: ${String(error)}`);
        });
    }
  };

  const deleteToken = (): void => {
    addLog('deleteToken() called');
    writePreference('native-push-opted-out', true);
    setIsRegisteredOnBackend(false);
    setLastError(undefined);
    if (isNativeApp) {
      console.log('[NativePush:PWA] deleteToken called');
      if (rollbackTimeoutReference.current) {
        clearTimeout(rollbackTimeoutReference.current);
      }

      const previousHasToken = hasToken;
      const previousStatus = status;

      setHasToken(false);
      setStatus('prompt');

      rollbackTimeoutReference.current = setTimeout(() => {
        console.warn('[NativePush:PWA] deleteToken timeout: rolling back optimistic update');
        addLog('deleteToken timeout: rolling back optimistic update');
        setHasToken(previousHasToken);
        setStatus(previousStatus);
      }, 5000);

      nativePushBridge.deleteToken();
    }
  };

  const openSettings = (): void => {
    writePreference('native-push-opted-out', false);
    addLog('openSettings() called');
    setLastError(undefined);
    if (isNativeApp) {
      console.log('[NativePush:PWA] openSettings called');
      nativePushBridge.openSettings();
    }
  };

  return {
    isNativeApp,
    status,
    hasToken,
    isRegisteredOnBackend,
    hasRegistrationFailed,
    isUnauthenticated,
    isOptedOut,
    requestPermission,
    deleteToken,
    openSettings,
    logs,
    lastError,
  };
}
