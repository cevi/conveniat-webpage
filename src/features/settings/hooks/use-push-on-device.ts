'use client';
import { useNativePushState } from '@/components/native-push-provider';
import { useAuthStatus } from '@/hooks/use-auth-status';
import { usePreference } from '@/hooks/use-preference';
import { usePushNotificationState } from '@/hooks/use-push-notification-state';
import type { Locale } from '@/types/types';

/** `unknown` while a change runs and wherever neither on nor off is certain */
export type PushOnDevice = 'on' | 'off' | 'signedOut' | 'unsupported' | 'unknown';

interface UsePushOnDeviceResult {
  state: PushOnDevice;
  /** what the browser says; in the native app only `native` counts */
  web: ReturnType<typeof usePushNotificationState>;
  native: ReturnType<typeof useNativePushState>;
  /** the phone and our server both agree to push, in the native app */
  isNativeSubscribed: boolean;
}

/** Whether this device gets pushes, in a browser and in the native app. */
export const usePushOnDevice = (locale: Locale): UsePushOnDeviceResult => {
  const authStatus = useAuthStatus();
  const web = usePushNotificationState({ registrationSource: '/app/settings', locale });
  const native = useNativePushState();
  const registeredToken = usePreference('native-push-registered-token');

  // Every start registers the phone again. Without a network that does not go through, but the
  // server still has the phone from the last time and pushes keep coming.
  const isRegistered =
    native.isRegisteredOnBackend || (registeredToken !== '' && !native.hasRegistrationFailed);
  const isNativeSubscribed =
    !native.isOptedOut &&
    native.hasToken &&
    native.status === 'granted' &&
    isRegistered &&
    authStatus === 'authenticated';

  const readState = (): PushOnDevice => {
    if (authStatus === 'unauthenticated' || native.isUnauthenticated) return 'signedOut';
    if (authStatus !== 'authenticated') return 'unknown';
    if (native.isNativeApp) {
      if (isNativeSubscribed) return 'on';
      // allowed, but the server has not stored this phone yet: neither on nor off
      return native.isOptedOut || native.status === 'denied' || native.status === 'prompt'
        ? 'off'
        : 'unknown';
    }
    if (!web.isChecked || web.isLoading) return 'unknown';
    if (!web.isSupported) return 'unsupported';
    return web.isSubscribed ? 'on' : 'off';
  };

  return { state: readState(), web, native, isNativeSubscribed };
};
