'use client';

import { Button } from '@/components/ui/buttons/button';
import {
  PushError,
  turnOnPushText,
  WhyPush,
  WithoutPushNotice,
} from '@/features/onboarding/components/push-step-texts';
import { readPreference, writePreference } from '@/lib/preferences';
import type { StaticTranslationString } from '@/types/types';
import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

const deniedText: StaticTranslationString = {
  en: 'Push is blocked in your phone’s settings. Allow notifications for this app there.',
  de: 'Push ist in den Einstellungen deines Handys gesperrt. Erlaube dort die Mitteilungen für diese App.',
  fr: 'Le push est bloqué dans les réglages de ton téléphone. Autorise les notifications pour cette app.',
};

const openSettingsButtonText: StaticTranslationString = {
  en: 'Open Settings',
  de: 'Einstellungen öffnen',
  fr: 'Ouvrir les réglages',
};

export const pushFailedText: StaticTranslationString = {
  en: 'Push could not be turned on. Try again, or later in the settings.',
  de: 'Push liess sich nicht einschalten. Versuche es nochmals oder später in den Einstellungen.',
  fr: 'Le push n’a pas pu être activé. Réessaie, ou plus tard dans les réglages.',
};

/**
 * How long the app may take to answer. The system's own prompt can stay open for longer: an
 * answer that comes later still counts and removes the error.
 */
export const ANSWER_TIMEOUT_MS = 15_000;

/**
 * Enabling push here overrides an opt-out made earlier in the settings, which is kept
 * across logouts. Left in place, the app would never register the token the user just
 * allowed.
 */
const clearPushOptOut = (): void => writePreference('native-push-opted-out', false);

const handleOpenSettings = (): void => {
  clearPushOptOut();
  globalThis.AppWebViewNativePush?.openSettings();
};

interface NativePushEventDetail {
  type?: string;
  payload?: Record<string, unknown>;
}

export const NativePushSubscriptionManager: React.FC<{
  callback: () => void;
  locale: 'de' | 'fr' | 'en';
}> = ({ callback, locale }) => {
  const [isRequesting, setIsRequesting] = useState(false);
  const [isDenied, setIsDenied] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const callbackReference = useRef(callback);
  const hasAdvancedReference = useRef(false);

  useEffect(() => {
    callbackReference.current = callback;
  }, [callback]);

  const advance = useCallback((): void => {
    if (!hasAdvancedReference.current) {
      hasAdvancedReference.current = true;
      setIsRequesting(false);
      callbackReference.current();
    }
  }, []);

  // Track whether this is the initial mount check vs returning from settings
  const isInitialMountReference = useRef(true);
  // Track whether the user explicitly tapped "Push einschalten"
  const userRequestedEnableReference = useRef(false);

  useEffect(() => {
    // Check current status on mount
    globalThis.AppWebViewNativePush?.getStatus();

    const handleEvent = (event: Event): void => {
      const customEvent = event as CustomEvent<NativePushEventDetail | null>;
      const detail = customEvent.detail ?? {};
      const type = detail.type;
      const payload = detail.payload ?? {};

      // Already on when the step opened, and not turned off by whoever used the device before.
      const isOnFromTheStart =
        isInitialMountReference.current && !readPreference('native-push-opted-out');

      if (type === 'native-push-error') {
        setIsRequesting(false);
        setHasFailed(userRequestedEnableReference.current);
      } else if (type === 'native-push-status') {
        setHasFailed(false);
        const label = payload['authorizationLabel'] ?? payload['status'];
        if (label === 'authorized' || label === 'granted' || label === 'provisional') {
          setIsDenied(false);
          setIsAuthorized(true);
          // Only auto-advance if it's initial mount check (already granted before onboarding)
          // OR if the user explicitly clicked "Push einschalten".
          // NEVER auto-advance when returning from Android system settings.
          if (isOnFromTheStart || userRequestedEnableReference.current) {
            advance();
          }
        } else if (label === 'denied') {
          setIsRequesting(false);
          // Android also says `denied` before it ever asked. Only after a tap does it mean that
          // the prompt cannot help any more.
          setIsDenied(userRequestedEnableReference.current);
          setIsAuthorized(false);
        } else {
          // not-determined or unknown — permission dialog dismissed without granting
          setIsRequesting(false);
          setIsDenied(false);
          setIsAuthorized(false);
        }
        isInitialMountReference.current = false;
      } else if (
        // A token alone does not say that push is allowed: Android issues one without permission.
        type === 'native-push-token' &&
        typeof payload['token'] === 'string' &&
        userRequestedEnableReference.current
      ) {
        globalThis.AppWebViewNativePush?.getStatus();
      }
    };

    globalThis.addEventListener('app-webview-native-push-event', handleEvent);
    if (typeof document !== 'undefined') {
      document.addEventListener('app-webview-native-push-event', handleEvent);
    }

    const handleFocus = (): void => {
      // Re-check status when user returns from settings (focus/visibility change)
      // isInitialMountReference is false, userRequestedEnableReference is false, so it will ONLY
      // update isDenied/isAuthorized UI state without calling advance().
      globalThis.AppWebViewNativePush?.getStatus();
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);

    return (): void => {
      globalThis.removeEventListener('app-webview-native-push-event', handleEvent);
      document.removeEventListener('app-webview-native-push-event', handleEvent);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
    };
  }, [advance]);

  useEffect(() => {
    if (!isRequesting) return;
    const timer = setTimeout(() => {
      setIsRequesting(false);
      setHasFailed(true);
    }, ANSWER_TIMEOUT_MS);
    return (): void => clearTimeout(timer);
  }, [isRequesting]);

  const handleEnable = (): void => {
    clearPushOptOut();
    setHasFailed(false);
    userRequestedEnableReference.current = true;
    if (isAuthorized) {
      advance();
    } else if (globalThis.AppWebViewNativePush === undefined) {
      setHasFailed(true);
    } else {
      setIsRequesting(true);
      globalThis.AppWebViewNativePush.requestPermission();
    }
  };

  if (isDenied) {
    return (
      <div className="flex flex-col gap-4">
        <WithoutPushNotice locale={locale}>{deniedText[locale]}</WithoutPushNotice>
        <Button variant="primary" size="touch" className="w-full" onClick={handleOpenSettings}>
          {openSettingsButtonText[locale]}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <WhyPush locale={locale} />
      {hasFailed ? (
        <PushError>{pushFailedText[locale]}</PushError>
      ) : (
        <WithoutPushNotice locale={locale} />
      )}
      <Button
        variant="primary"
        size="touch"
        className="mt-4 w-full"
        onClick={handleEnable}
        disabled={isRequesting}
      >
        {isRequesting && (
          <div className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-white border-t-transparent" />
        )}
        {turnOnPushText[locale]}
      </Button>
    </div>
  );
};
