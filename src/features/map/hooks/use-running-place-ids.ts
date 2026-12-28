import { runningPlaceIdsAt } from '@/features/map/utils/running-places';
import { useNow } from '@/hooks/use-now';
import { useTRPC } from '@/trpc/client';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

const REFRESH_INTERVAL_MS = 60_000;

/**
 * The places with a programme block running now, for the "now" dot on their pins. It only reads
 * the programme the device already holds, from Home, Programm or the offline download, and never
 * asks for it: the whole programme is too much to load for a dot.
 */
export const useRunningPlaceIds = (): ReadonlySet<string> => {
  const trpc = useTRPC();
  const now = useNow(REFRESH_INTERVAL_MS);
  const { data: entries } = useQuery(
    trpc.schedule.getScheduleEntries.queryOptions(undefined, { enabled: false }),
  );

  // as a string, so the pins are redrawn when a block starts or ends and not every minute
  const ids = useMemo(
    () =>
      // the persisted query cache may hold anything an older version stored under this key
      [...runningPlaceIdsAt(Array.isArray(entries) ? entries : [], now)].sort().join(','),
    [entries, now],
  );
  return useMemo(() => new Set(ids === '' ? [] : ids.split(',')), [ids]);
};
