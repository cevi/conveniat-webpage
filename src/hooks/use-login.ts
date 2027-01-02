'use client';

import { useNativeAppLoginEvents } from '@/hooks/use-native-app-login-events';
import { handleLogin, showLoginFailed } from '@/utils/login-handler';
import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * How long a button waits at most. `handleLogin` reports a login that did not start well before
 * that; this ends the wait when the browser never leaves the page after all, like when the user
 * stops it from loading Cevi.DB.
 */
const WAIT_LIMIT_MS = 60_000;

/**
 * The login behind a button, with its waiting state. The browser leaves the page once Cevi.DB
 * answers, so the wait ends here only when the login did not start, or when the user comes back
 * without having logged in.
 */
export const useLogin = (): {
  /**
   * Starts the login, see `handleLogin` for its `options`; without `onFailed` a toast says that it
   * failed.
   */
  login: (callbackUrl?: string, onFailed?: () => void, options?: { adminMode?: boolean }) => void;
  /** From the tap until the browser leaves the page. */
  isConnecting: boolean;
} => {
  const [isConnecting, setIsConnecting] = useState(false);
  const waitLimit = useRef<ReturnType<typeof setTimeout>>(undefined);

  const clearWaitLimit = useCallback((): void => clearTimeout(waitLimit.current), []);
  const stopWaiting = useCallback((): void => {
    clearTimeout(waitLimit.current);
    setIsConnecting(false);
  }, []);

  const login = (
    callbackUrl?: string,
    onFailed?: () => void,
    options?: { adminMode?: boolean },
  ): void => {
    if (isConnecting) return;
    const onUnreachable = (): void => {
      stopWaiting();
      if (onFailed === undefined) showLoginFailed(() => login(callbackUrl, undefined, options));
      else onFailed();
    };
    const isStarting = handleLogin(callbackUrl, onUnreachable, options);
    // another button of the page is already on its way to Cevi.DB
    if (!isStarting) return;
    setIsConnecting(true);
    waitLimit.current = setTimeout(stopWaiting, WAIT_LIMIT_MS);
  };

  // In the native app the login opens in the system browser and this page stays: that may take as
  // long as it needs, and closing the browser ends the wait.
  useNativeAppLoginEvents({ onOpened: clearWaitLimit, onCancelled: stopWaiting });

  useEffect(() => {
    // the back button can bring the page back as it was left, with the button still waiting
    const handlePageShow = (event: PageTransitionEvent): void => {
      if (event.persisted) stopWaiting();
    };
    globalThis.addEventListener('pageshow', handlePageShow);
    return (): void => {
      clearTimeout(waitLimit.current);
      globalThis.removeEventListener('pageshow', handlePageShow);
    };
  }, [stopWaiting]);

  return { login, isConnecting };
};
