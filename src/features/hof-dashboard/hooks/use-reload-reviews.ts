'use client';
import { useTRPC } from '@/trpc/client';
import { useCallback } from 'react';

import { useQueryClient } from '@tanstack/react-query';

/** Loads everything again that shows how one of a Hof's submissions was answered. */
export const useReloadReviews = (): ((hofId: string) => Promise<void>) => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return useCallback(
    async (hofId: string): Promise<void> => {
      await Promise.all([
        queryClient.invalidateQueries(trpc.hofDashboard.getHofDashboard.queryFilter({ hofId })),
        queryClient.invalidateQueries(trpc.hofDashboard.getHofOverview.pathFilter()),
        queryClient.invalidateQueries(trpc.hofDashboard.getReviewQueueList.pathFilter()),
        queryClient.invalidateQueries(trpc.hofDashboard.getMaterialOrderList.pathFilter()),
        queryClient.invalidateQueries(trpc.hofDashboard.getAuditLogList.pathFilter()),
      ]);
    },
    [trpc, queryClient],
  );
};
