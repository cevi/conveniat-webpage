'use client';
import { Button } from '@/components/ui/buttons/button';
import { EmptyState } from '@/components/ui/empty-state';
import { recheckNetwork } from '@/hooks/use-online-status';
import type { Locale, StaticTranslationString } from '@/types/types';
import type { QueryAvailabilityInput } from '@/utils/query-availability';
import { isUnavailable, queryAvailability } from '@/utils/query-availability';
import { retryButtonTranslation } from '@/utils/shared-translations';
import { cn } from '@/utils/tailwindcss-override';
import { AlertCircle, RefreshCw, WifiOff } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';

const youAreOfflineText: StaticTranslationString = {
  en: 'You are offline',
  de: 'Du bist offline',
  fr: 'Vous êtes hors ligne',
};

const loadsWhenOnlineText: StaticTranslationString = {
  en: 'This loads as soon as you have signal again.',
  de: 'Das lädt, sobald du wieder Empfang hast.',
  fr: 'Le contenu se charge dès que tu as de nouveau du réseau.',
};

const tryAgainText: StaticTranslationString = {
  en: 'Please try again.',
  de: 'Bitte versuche es nochmals.',
  fr: 'Réessaie.',
};

/** How long the retry shows as under way offline: as long as the worker waits for an answer. */
const NETWORK_CHECK_MS = 3000;

/** A TanStack query, as far as {@link QueryUnavailable} reads it. */
export type UnavailableQuery = QueryAvailabilityInput & {
  isFetching: boolean;
  refetch: () => unknown;
};

/**
 * What a screen shows instead of data it does not have: offline without a cached copy, or a
 * failed load, each with the way to try again. An empty state in its place would say that the
 * content does not exist.
 *
 * Offline the query starts again by itself once the connection is back; the button only has the
 * network checked now rather than at the next interval. Renders nothing for a query that has
 * data or is still loading.
 */
export const QueryUnavailable: React.FC<{
  query: UnavailableQuery;
  /** why the screen needs a connection, under "Du bist offline" */
  offlineDescription?: string;
  /** what could not be loaded */
  errorTitle: string;
  /** what to do about it, when that is more than trying again */
  errorDescription?: string;
  /** what else to load again with the query, when it failed along with it */
  onRetry?: () => void;
  locale: Locale;
  className?: string;
}> = ({ query, offlineDescription, errorTitle, errorDescription, onRetry, locale, className }) => {
  const [isCheckingNetwork, setIsCheckingNetwork] = useState(false);
  const availability = queryAvailability(query);
  if (!isUnavailable(availability)) return;

  const isOffline = availability === 'offline';
  const isBusy = query.isFetching || (isOffline && isCheckingNetwork);

  const retry = (): void => {
    if (isOffline) {
      recheckNetwork();
      setIsCheckingNetwork(true);
      setTimeout(() => setIsCheckingNetwork(false), NETWORK_CHECK_MS);
    }
    void query.refetch();
    onRetry?.();
  };

  return (
    <div role={isOffline ? 'status' : 'alert'} className={className}>
      <EmptyState
        icon={isOffline ? WifiOff : AlertCircle}
        title={isOffline ? youAreOfflineText[locale] : errorTitle}
        description={
          isOffline
            ? (offlineDescription ?? loadsWhenOnlineText[locale])
            : (errorDescription ?? tryAgainText[locale])
        }
        action={
          <Button variant="quiet" size="touch" onClick={retry} disabled={isBusy}>
            <RefreshCw className={cn(isBusy && 'animate-spin')} aria-hidden="true" />
            {retryButtonTranslation[locale]}
          </Button>
        }
      />
    </div>
  );
};
