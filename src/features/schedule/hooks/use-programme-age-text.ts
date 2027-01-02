import { useDataAgeText } from '@/hooks/use-data-age-text';
import { useTRPC } from '@/trpc/client';
import type { Locale } from '@/types/types';
import { useQuery } from '@tanstack/react-query';

/**
 * How old the programme on the screen is, see {@link useDataAgeText}. A block takes its slot from the
 * list and its text from an answer of its own, so the older of the two counts.
 *
 * @param locale - The reader's language.
 * @param blockId - The block shown, if one is.
 */
export const useProgrammeAgeText = (locale: Locale, blockId?: string): string | undefined => {
  const trpc = useTRPC();
  // both only read the cache, the screens themselves do the fetching
  const list = useQuery(
    trpc.schedule.getScheduleEntries.queryOptions(undefined, { enabled: false }),
  );
  const block = useQuery(
    trpc.schedule.getById.queryOptions({ id: blockId ?? '' }, { enabled: false }),
  );

  // an empty list shows no programme that could be old
  const listUpdatedAt = (list.data?.length ?? 0) > 0 ? list.dataUpdatedAt : 0;
  return useDataAgeText(locale, [listUpdatedAt, block.dataUpdatedAt]);
};
