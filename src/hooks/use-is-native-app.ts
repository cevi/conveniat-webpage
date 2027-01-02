'use client';

import { isNativeAppWebView } from '@/utils/standalone-check';
import { useSyncExternalStore } from 'react';

const unsubscribe = (): void => {};
const subscribeToNothing = (): (() => void) => unsubscribe;

/** Whether the page runs in the WebView of a native app. False while the server renders. */
export const useIsNativeApp = (): boolean =>
  useSyncExternalStore(subscribeToNothing, isNativeAppWebView, () => false);
