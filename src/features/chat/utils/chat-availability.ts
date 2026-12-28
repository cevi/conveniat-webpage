import type { QueryAvailability, QueryAvailabilityInput } from '@/utils/query-availability';
import { queryAvailability } from '@/utils/query-availability';

/** `notMember` when the server no longer lets the user see a chat the phone has cached. */
export type ChatAvailability = QueryAvailability | 'notMember';

/** The {@link queryAvailability} of a single chat, which its user may have left. */
export const chatAvailability = (
  query: QueryAvailabilityInput & {
    error: { data?: { code?: string } | null | undefined } | null;
  },
): ChatAvailability => {
  // Cached data means the user could read the chat before; NOT_FOUND now means they left or
  // were removed. Without a cache it may just as well be a chat that never existed.
  if (query.error?.data?.code === 'NOT_FOUND' && query.data !== undefined) return 'notMember';
  return queryAvailability(query);
};
