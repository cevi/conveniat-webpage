'use client';

import { PreviewError } from '@/app/(frontend)/[locale]/[design]/(payload-pages)/[[...slugs]]/preview-error';
import { ConnectionLost } from '@/components/error-boundary/connection-lost';
import { Button } from '@/components/ui/buttons/button';
import { EmptyState } from '@/components/ui/empty-state';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { useOnlineStatus } from '@/hooks/use-online-status';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { isConnectionLostError } from '@/utils/connection-lost-error';
import { reportPageError } from '@/utils/report-page-error';
import { retryButtonTranslation } from '@/utils/shared-translations';
import { cn } from '@/utils/tailwindcss-override';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useOffline } from 'next/offline';
import type React from 'react';
import { useEffect, useTransition } from 'react';

const title: StaticTranslationString = {
  de: 'Die Seite konnte nicht geladen werden',
  en: 'The page could not be loaded',
  fr: "La page n'a pas pu être chargée",
};

const description: StaticTranslationString = {
  de: 'Bei uns ist ein Fehler aufgetreten. Versuche es erneut oder schau in ein paar Minuten nochmals vorbei.',
  en: 'Something went wrong on our side. Try again, or come back in a few minutes.',
  fr: 'Une erreur est survenue de notre côté. Réessaie ou reviens dans quelques minutes.',
};

/**
 * What a CMS page shows when it fails, inside the header and the menu. A page that does not exist
 * is no failure, `not-found.tsx` shows that one.
 */
const CmsPageError: React.FC<{ error: unknown; retry: () => void }> = ({ error, retry }) => {
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const isPreview = useSearchParams().get('preview') === 'true';
  const isOnline = useOnlineStatus();
  // on wifi without an uplink a retry waits for the network, and only Next.js knows that it does
  const isRetryWaiting = useOffline();
  const [isRetrying, startRetry] = useTransition();
  const isConnectionLost = isConnectionLostError(error);

  useEffect(() => {
    console.error(error);
    if (isPreview || isConnectionLost || !navigator.onLine) return;
    reportPageError(error, { context: 'cms-page-error-boundary' });
  }, [error, isPreview, isConnectionLost]);

  if (isPreview) return <PreviewError />;
  if (isConnectionLost || !isOnline || isRetryWaiting) return <ConnectionLost />;

  return (
    <div className="flex min-h-[50vh] w-full items-center justify-center p-4">
      <EmptyState
        icon={AlertTriangle}
        title={title[locale]}
        description={description[locale]}
        className="w-full max-w-md"
        action={
          <Button
            variant="primary"
            size="touch"
            className="w-64 max-w-full"
            disabled={isRetrying}
            onClick={() => startRetry(() => retry())}
          >
            <RefreshCw aria-hidden="true" className={cn(isRetrying && 'animate-spin')} />
            {retryButtonTranslation[locale]}
          </Button>
        }
      />
    </div>
  );
};

export default CmsPageError;
