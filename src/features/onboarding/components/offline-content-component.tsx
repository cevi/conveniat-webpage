'use client';
import { Button } from '@/components/ui/buttons/button';
import {
  offlineContentBackgroundButton,
  offlineContentDescription,
  offlineContentDownloadButton,
  offlineContentDownloading,
  offlineContentError,
  offlineContentNotNowButton,
  offlineContentPreparing,
  offlineContentRetryButton,
  offlineContentServiceWorkerError,
  offlineContentSuccess,
  offlineContentTitle,
} from '@/features/onboarding/onboarding-constants';
import { useOfflineDownload } from '@/hooks/use-offline-download';
import { syncAllOfflineData } from '@/lib/chat-sync';
import { writePreference } from '@/lib/preferences';
import type { Locale } from '@/types/types';
import { motion } from 'framer-motion';
import { Check, CircleAlert, CloudOff, LoaderCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import type React from 'react';
import { useEffect, useRef } from 'react';

import { useTRPC } from '@/trpc/client';
import { useQueryClient } from '@tanstack/react-query';

interface OfflineContentEntrypointComponentProperties {
  /** The user answered: the download ran, or they do not want it. */
  callback: () => void;
  /** The user went on while there was no download to offer. */
  onPostpone: () => void;
  locale: Locale;
}

export const OfflineContentEntrypointComponent: React.FC<
  OfflineContentEntrypointComponentProperties
> = ({ callback, onPostpone, locale }) => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const router = useRouter();

  const { status, progress, startDownload } = useOfflineDownload({
    checkSwReadyOnMount: true,
    onSuccess: () => callback(),
    dataSyncFn: () => syncAllOfflineData({ trpc, queryClient }),
  });

  // Prefetch main destinations while user decides on offline download.
  //
  // Guarded so each path is fetched once per mount: `router.prefetch()` can change the `router`
  // identity this effect depends on, and with `staleTimes.dynamic` at 0 a repeat call always hits
  // the network instead of the prefetch cache, so an unguarded effect re-issues the same `?_rsc=`
  // request for as long as this step stays on screen.
  const prefetchedReference = useRef(false);
  useEffect(() => {
    if (prefetchedReference.current) return;
    prefetchedReference.current = true;
    try {
      router.prefetch('/app/dashboard');
      router.prefetch('/app/chat');
    } catch {
      // ignore
    }
  }, [router]);

  const handleDownload = (): void => {
    startDownload();
  };

  const handleNotNow = (): void => {
    // A browser without service workers never has a download to offer, so once is enough.
    const isOfferPending =
      'serviceWorker' in navigator && (status === 'checking' || status === 'sw-error');
    if (isOfferPending) onPostpone();
    else callback();
  };

  // Leaving ends what this page still fetches; the worker's own download goes on.
  const handleContinueInBackground = (): void => {
    writePreference('offline-data-sync-pending', true);
    callback();
  };

  return (
    <>
      <div className="mb-8 flex flex-col items-center gap-4">
        <div className="space-y-2 text-center">
          <h2 className="font-heading text-heading text-[17px] leading-snug font-bold">
            {offlineContentTitle[locale]}
          </h2>
          {status !== 'error' && (
            <p className="text-[15px] leading-normal text-balance text-green-700">
              {offlineContentDescription[locale]}
            </p>
          )}
        </div>
      </div>

      <div className="w-full space-y-4">
        {(status === 'checking' || status === 'idle') && (
          <div className="flex flex-col gap-3">
            <Button
              variant="primary"
              size="touch"
              className="w-full"
              disabled={status === 'checking'}
              onClick={handleDownload}
            >
              {status === 'checking' && (
                <LoaderCircle className="animate-spin" aria-hidden="true" />
              )}
              {
                (status === 'checking' ? offlineContentPreparing : offlineContentDownloadButton)[
                  locale
                ]
              }
            </Button>
            <Button
              variant="plain"
              size="touch"
              className="w-full text-green-500"
              onClick={handleNotNow}
            >
              {offlineContentNotNowButton[locale]}
            </Button>
          </div>
        )}

        {status === 'downloading' && (
          <div className="w-full space-y-2">
            <div className="text-center text-[15px] font-medium text-green-700">
              {offlineContentDownloading[locale]} (
              {progress.total > 0
                ? Math.min(100, Math.round((progress.current / progress.total) * 100))
                : 0}
              %)
            </div>
            <div className="bg-tint h-2 w-full overflow-hidden rounded-full">
              <motion.div
                className="bg-conveniat-green relative h-full overflow-hidden"
                initial={{ width: 0 }}
                animate={{
                  width: `${progress.total > 0 ? Math.min(100, (progress.current / progress.total) * 100) : 0}%`,
                }}
                transition={{ duration: 0.3, ease: 'easeOut' }}
              >
                <motion.div
                  className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent"
                  animate={{ x: ['-100%', '200%'] }}
                  transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
                />
              </motion.div>
            </div>
            <Button
              variant="plain"
              size="touch"
              className="w-full text-green-500"
              onClick={handleContinueInBackground}
            >
              {offlineContentBackgroundButton[locale]}
            </Button>
          </div>
        )}

        {status === 'success' && (
          <div className="bg-tint flex items-start gap-2.5 rounded-xl p-3 text-left text-[15px] leading-normal text-green-700">
            <Check className="text-conveniat-green mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{offlineContentSuccess[locale]}</span>
          </div>
        )}

        {status === 'error' && (
          <div className="flex flex-col gap-3">
            <div
              role="alert"
              className="bg-danger-soft text-danger-text flex items-start gap-2.5 rounded-xl p-3 text-left text-[15px] leading-normal"
            >
              <CircleAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{offlineContentError[locale]}</span>
            </div>
            <Button variant="primary" size="touch" className="w-full" onClick={handleDownload}>
              {offlineContentRetryButton[locale]}
            </Button>
            <Button
              variant="plain"
              size="touch"
              className="w-full text-green-500"
              onClick={handleNotNow}
            >
              {offlineContentNotNowButton[locale]}
            </Button>
          </div>
        )}

        {status === 'sw-error' && (
          <div className="flex flex-col gap-3">
            <div className="bg-quiet flex items-start gap-2.5 rounded-xl p-3 text-left text-[15px] leading-normal text-green-700">
              <CloudOff
                className="text-conveniat-green mt-0.5 h-5 w-5 shrink-0"
                aria-hidden="true"
              />
              <span>{offlineContentServiceWorkerError[locale]}</span>
            </div>
            <Button variant="primary" size="touch" className="w-full" onClick={handleNotNow}>
              {offlineContentNotNowButton[locale]}
            </Button>
          </div>
        )}
      </div>
    </>
  );
};
