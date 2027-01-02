import { useNow } from '@/hooks/use-now';
import type { Locale } from '@/types/types';
import { formatDataAge } from '@/utils/data-age';

/**
 * How old the data on the screen is, for the offline banner, or `undefined` while there is none.
 * A screen that shows several answers is as old as the oldest of them.
 *
 * @param locale - The reader's language.
 * @param fetchedAt - The `dataUpdatedAt` of each answer, which the query cache keeps over a
 *   restart. It is 0 for one that is not there.
 */
export const useDataAgeText = (
  locale: Locale,
  fetchedAt: readonly number[],
): string | undefined => {
  const now = useNow();
  const times = fetchedAt.filter((time) => time > 0);
  return times.length === 0 ? undefined : formatDataAge(Math.min(...times), now, locale);
};
