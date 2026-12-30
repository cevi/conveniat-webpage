import { useTRPC, type RouterOutputs } from '@/trpc/client';
import type { Locale } from '@/types/types';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';

/**
 * The places of the camp map for a small map or a card that points to one. It takes the copy on
 * the device whatever its age, online and offline: refreshing it is up to the Karte, where such a
 * card leads.
 */
export const useMapPlaces = (
  locale: Locale,
  { enabled = true }: { enabled?: boolean } = {},
): UseQueryResult<RouterOutputs['map']['getMapAnnotations']> => {
  const trpc = useTRPC();
  return useQuery(
    trpc.map.getMapAnnotations.queryOptions(
      { locale },
      { enabled, staleTime: Infinity, refetchInterval: false, refetchOnWindowFocus: false },
    ),
  ) as UseQueryResult<RouterOutputs['map']['getMapAnnotations']>;
};
