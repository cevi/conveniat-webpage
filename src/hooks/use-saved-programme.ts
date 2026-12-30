'use client';

import { onlineStatusStore } from '@/hooks/use-online-status';
import type { Locale } from '@/types/types';
import { ServiceWorkerMessages } from '@/utils/service-worker-messages';
import { isPWAStandalone } from '@/utils/standalone-check';
import { useEffect } from 'react';

/**
 * Has the service worker keep the programme for offline use: when the app starts, when the
 * connection returns, and when the worker of a new release takes over. The worker loads the page
 * only if it does not have it yet, see `saveProgramme`.
 */
export const useSavedProgramme = (locale: Locale): void => {
  useEffect(() => {
    if (!('serviceWorker' in navigator) || !isPWAStandalone()) return;
    const { serviceWorker } = navigator;

    const askWorker = (): void => {
      if (!onlineStatusStore.getSnapshot()) return;
      // on the first start, the worker is still installing
      void serviceWorker.ready.then((registration) => {
        registration.active?.postMessage({ type: ServiceWorkerMessages.SAVE_PROGRAMME, locale });
      });
    };

    askWorker();
    const unsubscribe = onlineStatusStore.subscribe(askWorker);
    serviceWorker.addEventListener('controllerchange', askWorker);
    return (): void => {
      unsubscribe();
      serviceWorker.removeEventListener('controllerchange', askWorker);
    };
  }, [locale]);
};
