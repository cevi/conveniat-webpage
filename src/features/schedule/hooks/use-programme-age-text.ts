import { formatProgrammeAge } from '@/features/schedule/utils/programme-age';
import { useNow } from '@/hooks/use-now';
import { useTRPC } from '@/trpc/client';
import type { Locale } from '@/types/types';
import { useQuery } from '@tanstack/react-query';

/**
 * How old the programme on the screen is, for the offline banner, or `undefined` while there is
 * none.
 *
 * The query cache keeps the time of its last answer over a restart. A block takes its slot from the list and its text from an answer of its own, so the older of
 * the two counts.
 *
 * @param locale - The reader's language.
 * @param blockId - The block shown, if one is.
 */
export const useProgrammeAgeText = (locale: Locale, blockId?: string): string | undefined => {
  const trpc = useTRPC();
  const now = useNow();
  // both only read the cache, the screens themselves do the fetching
  const list = useQuery(
    trpc.schedule.getScheduleEntries.queryOptions(undefined, { enabled: false }),
  );
  const block = useQuery(
    trpc.schedule.getById.queryOptions({ id: blockId ?? '' }, { enabled: false }),
  );

  const times: number[] = [];
  if (list.data !== undefined && list.data.length > 0) times.push(list.dataUpdatedAt);
  if (block.data !== undefined) times.push(block.dataUpdatedAt);

  if (times.length === 0) return undefined;
  return formatProgrammeAge(Math.min(...times), now, locale);
};
