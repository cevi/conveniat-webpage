import type { CampScheduleEntry } from '@/features/map/utils/programme-at-place';
import { idOf } from '@/features/map/utils/programme-at-place';
import { useTRPC } from '@/trpc/client';
import { useMemo } from 'react';

import { useQuery } from '@tanstack/react-query';

/**
 * The programme at a place and the user's own Quartiere, read from the same queries as the
 * Programm, so a device holds them once, offline as well, and an edit reaches the map as soon as
 * it reaches the Programm.
 */
export const useProgrammeAtPlace = (
  placeId: string,
): { schedule: CampScheduleEntry[]; myQuartierIds: ReadonlySet<string> } => {
  const trpc = useTRPC();

  const { data: scheduleEntries } = useQuery(trpc.schedule.getScheduleEntries.queryOptions());
  const schedule = useMemo(
    () =>
      // the persisted query cache may hold anything an older version stored under this key
      (Array.isArray(scheduleEntries) ? scheduleEntries : []).filter(
        (entry) => idOf(entry.location) === placeId,
      ),
    [scheduleEntries, placeId],
  );
  const { data: myQuartiere } = useQuery(
    trpc.schedule.getMyQuartiere.queryOptions(undefined, {
      staleTime: 1000 * 60 * 5,
    }),
  );
  // the persisted query cache may hold anything an older version stored under this key
  const myQuartierIds = useMemo(
    () =>
      new Set(
        (Array.isArray(myQuartiere) ? myQuartiere : [])
          .map((quartier) => quartier.id)
          .filter((id) => typeof id === 'string'),
      ),
    [myQuartiere],
  );

  return { schedule, myQuartierIds };
};
