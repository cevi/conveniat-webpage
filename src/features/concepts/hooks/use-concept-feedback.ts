'use client';

import { FEEDBACK_REFRESH_MS } from '@/features/concepts/constants';
import type { ConceptFeedback } from '@/features/concepts/types';
import type { RouterInputs, TrpcError } from '@/trpc/client';
import { useTRPC } from '@/trpc/client';
import { errorReasonOf } from '@/utils/user-error-message';
import type { UseMutationResult } from '@tanstack/react-query';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

/**
 * What people wrote on a page, asked for again every few seconds while the page is in front. It
 * is never stored in the browser: a guest's access can end at any time.
 */
export const useConceptFeedback = (
  slug: string,
  initial: ConceptFeedback,
  isPreview: boolean,
): { feedback: ConceptFeedback; hasLostAccess: boolean } => {
  const trpc = useTRPC();
  const { data, error } = useQuery({
    ...trpc.concept.getFeedback.queryOptions({ slug }),
    initialData: initial,
    enabled: !isPreview,
    meta: { persist: false },
    staleTime: 0,
    // the next round asks again anyway
    retry: false,
    refetchInterval: (query): number | false =>
      errorReasonOf(query.state.error)?.reason === 'noAccess' ? false : FEEDBACK_REFRESH_MS,
    refetchOnWindowFocus: true,
  });
  return { feedback: data, hasLostAccess: errorReasonOf(error)?.reason === 'noAccess' };
};

type Procedures = 'createEntry' | 'updateEntry' | 'deleteEntry' | 'setItemClosed';
type Input<Name extends Procedures> = RouterInputs['concept'][Name];
type Change<Name extends Procedures> = UseMutationResult<ConceptFeedback, TrpcError, Input<Name>>;

/** Shows the feedback every change answers with, and asks for it anew when one was refused. */
const useApplyFeedback = (
  slug: string,
): { onSuccess: (feedback: ConceptFeedback) => Promise<void>; onError: () => void } => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const queryKey = trpc.concept.getFeedback.queryKey({ slug });
  return {
    onSuccess: async (feedback): Promise<void> => {
      // a round that started before the change would bring back the state before it
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, feedback);
    },
    onError: () => void queryClient.invalidateQueries({ queryKey }),
  };
};

export const useCreateEntry = (slug: string): Change<'createEntry'> => {
  const trpc = useTRPC();
  return useMutation(trpc.concept.createEntry.mutationOptions(useApplyFeedback(slug)));
};

export const useUpdateEntry = (slug: string): Change<'updateEntry'> => {
  const trpc = useTRPC();
  return useMutation(trpc.concept.updateEntry.mutationOptions(useApplyFeedback(slug)));
};

export const useDeleteEntry = (slug: string): Change<'deleteEntry'> => {
  const trpc = useTRPC();
  return useMutation(trpc.concept.deleteEntry.mutationOptions(useApplyFeedback(slug)));
};

export const useSetItemClosed = (slug: string): Change<'setItemClosed'> => {
  const trpc = useTRPC();
  return useMutation(trpc.concept.setItemClosed.mutationOptions(useApplyFeedback(slug)));
};
