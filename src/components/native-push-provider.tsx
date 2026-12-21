'use client';

import { useNativePush } from '@/hooks/use-native-push';
import type React from 'react';
import { createContext, use, useEffect } from 'react';

type NativePush = ReturnType<typeof useNativePush>;

const NativePushContext = createContext<NativePush | undefined>(undefined);

/**
 * Listens to the app's push events. The only place that runs `useNativePush`: every instance
 * handles every event, so a second one opens and reports a tapped notification twice.
 */
export function NativePushProvider({ children }: { children: React.ReactNode }): React.ReactNode {
  return <NativePushContext value={useNativePush()}>{children}</NativePushContext>;
}

/**
 * The push state of the native app. Asks the app for it again when the component is shown, which
 * also retries a registration that failed earlier.
 */
export function useNativePushState(): NativePush {
  const nativePush = use(NativePushContext);
  if (nativePush === undefined) {
    throw new Error('useNativePushState must be used within a NativePushProvider');
  }

  useEffect(() => {
    globalThis.AppWebViewNativePush?.getStatus();
  }, []);

  return nativePush;
}
