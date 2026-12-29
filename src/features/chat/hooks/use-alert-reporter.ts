import type { RouterOutputs } from '@/trpc/client';
import { useTRPC } from '@/trpc/client';
import { useQuery } from '@tanstack/react-query';

type AlertReporter = NonNullable<RouterOutputs['admin']['getAlertReporter']>;

/** Who raised the alert of a chat; undefined while it loads and for a chat that no alert opened. */
export const useAlertReporter = (chatId: string): AlertReporter | undefined => {
  const trpc = useTRPC();
  const { data } = useQuery(
    trpc.admin.getAlertReporter.queryOptions(
      { chatId },
      // a private number stays out of the cache the browser keeps on its disk
      { meta: { persist: false }, staleTime: 0 },
    ),
  );
  return data ?? undefined;
};
