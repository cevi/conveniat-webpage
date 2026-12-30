'use client';
import { scheduleEntriesCollection } from '@/lib/tanstack-db';
import { useTRPC } from '@/trpc/client';
import { useEffect } from 'react';

import { useQuery, useQueryClient } from '@tanstack/react-query';

/**
 * Drops a block the server says is gone from both offline copies of the programme, the persisted
 * list and the rows in `localStorage`, so it cannot be found without a connection either.
 *
 * The server answers the first request after an edit with the list from before it, so the list
 * may bring the block back once more; it is dropped again then.
 *
 * @param id - The block.
 * @param isDeleted - Whether the server answered that there is no such block. Never `true` for a
 *   request that failed or got no answer.
 */
export const useForgetDeletedEntry = (id: string, isDeleted: boolean): void => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: list, dataUpdatedAt } = useQuery(
    // eslint-disable-next-line unicorn/no-useless-undefined
    trpc.schedule.getScheduleEntries.queryOptions(undefined),
  );

  useEffect(() => {
    if (!isDeleted) return;
    if (scheduleEntriesCollection.has(id)) scheduleEntriesCollection.delete(id);

    if (list?.some((entry) => entry.id === id) !== true) return;
    queryClient.setQueryData(
      trpc.schedule.getScheduleEntries.queryKey(),
      list.filter((entry) => entry.id !== id),
      // the rest of the list is as old as before
      { updatedAt: dataUpdatedAt },
    );
  }, [id, isDeleted, list, dataUpdatedAt, queryClient, trpc]);
};
