'use client';

import type { ConceptText } from '@/features/concepts/components/concept-context';
import { FEEDBACK_REFRESH_MS, LIVE_REFRESH_MS } from '@/features/concepts/constants';
import type { ConceptFeedback, ConceptTextChangeEntry } from '@/features/concepts/types';
import type { RouterInputs, TrpcError } from '@/trpc/client';
import { useTRPC } from '@/trpc/client';
import { errorReasonOf } from '@/utils/user-error-message';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

/**
 * What people wrote on a page, asked for again every few seconds while the page is in front. It
 * is never stored in the browser: a guest's access can end at any time.
 */
export const useConceptFeedback = (
  slug: string,
  initial: ConceptFeedback,
  isPreview: boolean,
  /** whether the viewer is changing the text, so others may be too */
  isEditing: boolean,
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
    refetchInterval: (query): number | false => {
      if (errorReasonOf(query.state.error)?.reason === 'noAccess') return false;
      const isLive =
        isEditing ||
        Object.values(query.state.data?.textChanges ?? {}).some(({ isWriting }) => isWriting);
      return isLive ? LIVE_REFRESH_MS : FEEDBACK_REFRESH_MS;
    },
    refetchOnWindowFocus: true,
  });
  return { feedback: data, hasLostAccess: errorReasonOf(error)?.reason === 'noAccess' };
};

/** How soon a text is asked for again once the page knows there is a newer one. */
const CATCH_UP_MS = 200;

/** The text of a page. It is asked for again when `newest`, from the feedback, is a later one. */
export const useConceptText = (
  slug: string,
  initial: ConceptText,
  newest: string | undefined,
): ConceptText => {
  const trpc = useTRPC();
  const { data } = useQuery({
    ...trpc.concept.getText.queryOptions({ slug }),
    initialData: initial,
    meta: { persist: false },
    staleTime: Infinity,
    retry: false,
    refetchInterval: (query): number | false =>
      (query.state.data?.publishedAt ?? '') < (newest ?? '') ? CATCH_UP_MS : false,
  });
  return data;
};

/** The history of a topic, asked for when somebody opens it. */
export const useTextHistory = (
  slug: string,
  topic: string,
): UseQueryResult<ConceptTextChangeEntry[], TrpcError> => {
  const trpc = useTRPC();
  return useQuery({
    ...trpc.concept.getTextHistory.queryOptions({ slug, topic }),
    meta: { persist: false },
    staleTime: 0,
  });
};

/** Takes a change of the text back, then shows the text and the history as they are. */
export const useUndoTextChange = (
  slug: string,
): UseMutationResult<ConceptText, TrpcError, RouterInputs['concept']['undoTextChange']> => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return useMutation(
    trpc.concept.undoTextChange.mutationOptions({
      onSuccess: async (text) => {
        const queryKey = trpc.concept.getText.queryKey({ slug });
        await queryClient.cancelQueries({ queryKey });
        queryClient.setQueryData(queryKey, text);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: trpc.concept.getTextHistory.pathKey() }),
          queryClient.invalidateQueries({ queryKey: trpc.concept.getFeedback.queryKey({ slug }) }),
        ]);
      },
    }),
  );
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
