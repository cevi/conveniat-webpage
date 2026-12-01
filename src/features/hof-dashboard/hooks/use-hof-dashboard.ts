'use client';

import { useTRPC } from '@/trpc/client';
import type { Locale } from '@/types/types';

import { useQuery } from '@tanstack/react-query';

/** One Hof's dashboard data, shared by its views, the line under its name and the queue. */
export const useHofDashboard = (
  hofId: string,
  asAvp: boolean,
  locale: Locale,
  { enabled = true }: { enabled?: boolean } = {},
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- tRPC's query result
) => {
  const trpc = useTRPC();
  return useQuery(
    trpc.hofDashboard.getHofDashboard.queryOptions(
      { hofId, locale, asAvp },
      {
        enabled,
        // a reviewer's answer should reach the Hof within a look away; the app's defaults
        // would keep showing what was loaded until the next full reload
        staleTime: 30_000,
        refetchOnMount: true,
        refetchOnWindowFocus: true,
        // nothing here works offline, and yesterday's shape of it must not render after a deploy
        meta: { persist: false },
      },
    ),
  );
};
