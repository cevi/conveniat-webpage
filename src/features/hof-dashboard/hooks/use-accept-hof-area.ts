'use client';
import { toast } from '@/components/ui/toast';
import type { HofDashboardArea } from '@/features/hof-dashboard/constants';
import { useReloadReviews } from '@/features/hof-dashboard/hooks/use-reload-reviews';
import { translate } from '@/features/hof-dashboard/texts';
import { notifyFailure } from '@/features/hof-dashboard/utils/notify-failure';
import { useTRPC } from '@/trpc/client';
import type { Locale } from '@/types/types';
import { useState } from 'react';

import { useMutation } from '@tanstack/react-query';

/**
 * Accepts everything that counts of one Hof in the given areas, one area after the other, then
 * reloads the overview, the inbox and the Hof's dashboard, which all show it.
 */
export const useAcceptHofArea = (
  locale: Locale,
): {
  accept: (hofId: string, areas: readonly HofDashboardArea[]) => Promise<void>;
  /** The Hof being accepted right now, if any. */
  pendingHofId: string | undefined;
} => {
  const trpc = useTRPC();
  const reload = useReloadReviews();
  const mutation = useMutation(trpc.hofDashboard.acceptHofArea.mutationOptions());
  const [pendingHofId, setPendingHofId] = useState<string>();

  const accept = async (hofId: string, areas: readonly HofDashboardArea[]): Promise<void> => {
    setPendingHofId(hofId);
    let accepted = 0;
    try {
      for (const area of areas) accepted += await mutation.mutateAsync({ hofId, area });
      toast.success(translate('acceptAreaDone', locale, { n: accepted }));
    } catch {
      notifyFailure(locale, 'acceptAreaFailed');
    } finally {
      setPendingHofId(undefined);
    }
    await reload(hofId);
  };
  return { accept, pendingHofId };
};
