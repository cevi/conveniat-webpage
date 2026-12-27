'use client';

import { Button } from '@/components/ui/buttons/button';
import { EmptyState } from '@/components/ui/empty-state';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import type { Locale } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { reloadPage } from '@/utils/reload-page';
import {
  connectionLostDescriptionTranslation,
  connectionLostTitleTranslation,
  retryButtonTranslation,
} from '@/utils/shared-translations';
import { RefreshCw, WifiOff } from 'lucide-react';
import type React from 'react';

/**
 * Stands in for a page whose connection dropped while it loaded, with a way to load it again.
 *
 * It needs nothing from the server, so it renders even when the rest of the stream is missing.
 */
export const ConnectionLost: React.FC = () => {
  const locale = useCurrentLocale(i18nConfig) as Locale;

  return (
    <div className="flex min-h-[50vh] w-full items-center justify-center p-4">
      <EmptyState
        icon={WifiOff}
        title={connectionLostTitleTranslation[locale]}
        description={connectionLostDescriptionTranslation[locale]}
        className="w-full max-w-md"
        action={
          <Button variant="primary" size="touch" className="w-64 max-w-full" onClick={reloadPage}>
            <RefreshCw aria-hidden="true" />
            {retryButtonTranslation[locale]}
          </Button>
        }
      />
    </div>
  );
};
