'use client';

import type { ConceptText, PastConcept } from '@/features/concepts/components/concept-context';
import type { ConceptHistory, ConceptHistoryStop } from '@/features/concepts/types';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import type { RouterInputs, TrpcError } from '@/trpc/client';
import { useTRPC } from '@/trpc/client';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

/** How long the slider rests on a point before the page is asked for. */
const REST_MS = 150;

/** Every point in the history of a page, asked for when somebody opens it. */
export const useHistory = (slug: string): UseQueryResult<ConceptHistory, TrpcError> => {
  const trpc = useTRPC();
  return useQuery({
    ...trpc.concept.getHistory.queryOptions({ slug }),
    meta: { persist: false },
    staleTime: 0,
    // the points stay in their place while somebody goes through them
    refetchOnWindowFocus: false,
  });
};

/** The page at a point of its history. Until it is there, the one that was shown last stays. */
export const usePastPage = (
  slug: string,
  wanted: ConceptHistoryStop | undefined,
): { shown: { stop: ConceptHistoryStop; past: PastConcept } | undefined; isError: boolean } => {
  const trpc = useTRPC();
  const stop = useDebouncedValue(wanted, REST_MS);
  const { data, isError } = useQuery({
    ...trpc.concept.getPastPage.queryOptions({
      slug,
      at: stop?.at ?? '',
      changes: stop?.changes.map(({ id }) => id) ?? [],
    }),
    enabled: stop !== undefined,
    meta: { persist: false },
    refetchOnWindowFocus: false,
  });
  const [shown, setShown] = useState<{ stop: ConceptHistoryStop; past: PastConcept }>();
  if (stop !== undefined && data !== undefined && shown?.past !== data) {
    setShown({ stop, past: data });
  }
  return { shown, isError };
};

type Procedures = 'undoTextChange' | 'restorePage';

/** Shows the text a change of the history answers with, and forgets what was known before it. */
const useApplyText = (slug: string): { onSuccess: (text: ConceptText) => Promise<void> } => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return {
    onSuccess: async (text): Promise<void> => {
      const queryKey = trpc.concept.getText.queryKey({ slug });
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, text);
      queryClient.removeQueries({ queryKey: trpc.concept.getPastPage.pathKey() });
      await queryClient.invalidateQueries({
        queryKey: trpc.concept.getFeedback.queryKey({ slug }),
      });
    },
  };
};

type Change<Name extends Procedures> = UseMutationResult<
  ConceptText,
  TrpcError,
  RouterInputs['concept'][Name]
>;

/** Takes one change of the text back. */
export const useUndoTextChange = (slug: string): Change<'undoTextChange'> => {
  const trpc = useTRPC();
  return useMutation(trpc.concept.undoTextChange.mutationOptions(useApplyText(slug)));
};

/** Brings the page or one topic back to what it was. */
export const useRestorePage = (slug: string): Change<'restorePage'> => {
  const trpc = useTRPC();
  return useMutation(trpc.concept.restorePage.mutationOptions(useApplyText(slug)));
};
