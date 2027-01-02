import type { RouterOutputs } from '@/trpc/client';
import { useTRPC } from '@/trpc/client';
import { useEffect } from 'react';
import { useFormContext } from 'react-hook-form';

import { useQuery } from '@tanstack/react-query';

/** The free places are read again this often while the form is open. */
const PLACES_REFRESH_MS = 60_000;

/**
 * The Besuchstage with their free places, for the registration form around it. Every answer
 * counts as old at once, so opening the form, coming back to its tab and getting the connection
 * back all ask again, also where the browser kept a count from a few minutes ago.
 *
 * Sending the form asks again too: a day that filled up in the meantime refuses the registration,
 * and the choices below that message have to show the same places it speaks of.
 */
export const useVisitDayList = (): RouterOutputs['visitDay']['getVisitDayList'] | undefined => {
  const trpc = useTRPC();
  const { submitCount } = useFormContext().formState;
  const { data, refetch } = useQuery(
    trpc.visitDay.getVisitDayList.queryOptions(undefined, {
      staleTime: 0,
      refetchOnWindowFocus: true,
      refetchInterval: PLACES_REFRESH_MS,
    }),
  );

  // counted once the server has answered, whether it took the registration or not
  useEffect(() => {
    if (submitCount > 0) void refetch();
  }, [submitCount, refetch]);

  return data;
};
