import { Button } from '@/components/ui/buttons/button';
import { useTRPC } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { retryButtonTranslation } from '@/utils/shared-translations';
import { cn } from '@/utils/tailwindcss-override';
import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, RefreshCw, WifiOff } from 'lucide-react';
import type React from 'react';

/** Why nobody can enrol without signal, in a workshop and in the enrol sheet of a shift. */
export const enrolmentOfflineText: StaticTranslationString = {
  de: 'Du bist offline. Anmeldung nicht möglich.',
  en: 'You are offline. Enrollment unavailable.',
  fr: 'Vous êtes hors ligne. Inscription impossible.',
};

/** What a workshop and a shift say when the server did not tell who is enrolled. */
export const enrolmentStatusUnavailableText: StaticTranslationString = {
  de: 'Anmeldestatus konnte nicht geladen werden.',
  en: 'Could not load the enrollment status.',
  fr: "Impossible de charger l'état des inscriptions.",
};

/**
 * Stands where the enrolment of a workshop would be while its status is missing. Offline it
 * loads by itself once the connection is back; after a failure it can also be asked for again.
 */
export const EnrolmentUnavailable: React.FC<{ isOffline: boolean; locale: Locale }> = ({
  isOffline,
  locale,
}) => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const isRetrying = useIsFetching(trpc.schedule.getCourseStatuses.pathFilter()) > 0;

  const retry = (): void => {
    for (const filter of [
      trpc.schedule.getCourseStatuses.pathFilter(),
      trpc.schedule.getMyEnrollments.pathFilter(),
    ]) {
      void queryClient.refetchQueries({ ...filter, type: 'active' });
    }
  };

  const Icon = isOffline ? WifiOff : AlertTriangle;
  return (
    <div
      role="status"
      className="bg-quiet flex min-h-11 flex-wrap items-center gap-x-3 gap-y-2 rounded-[14px] px-3.5 py-2.5 text-green-700"
    >
      <span className="flex items-center gap-2 text-[15px]">
        <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
        {isOffline ? enrolmentOfflineText[locale] : enrolmentStatusUnavailableText[locale]}
      </span>
      {!isOffline && (
        <Button variant="outlined" size="touch" onClick={retry} disabled={isRetrying}>
          <RefreshCw className={cn(isRetrying && 'animate-spin')} aria-hidden="true" />
          {retryButtonTranslation[locale]}
        </Button>
      )}
    </div>
  );
};
