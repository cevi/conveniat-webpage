import { toast } from '@/components/ui/toast';
import {
  cancelChatLists,
  findCachedChat,
  invalidateChatLists,
  patchCachedChat,
} from '@/features/chat/utils/cached-chat-lists';
import { isFinalRefusal } from '@/features/chat/utils/is-final-refusal';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { chatErrorTexts } from '@/lib/chat-error-texts';
import type { RouterInputs, RouterOutputs, TrpcError, TrpcQueries } from '@/trpc/client';
import { useTRPC } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { tryAgainTranslation } from '@/utils/shared-translations';
import { userErrorMessage } from '@/utils/user-error-message';

import type { UseMutationResult } from '@tanstack/react-query';
import { useMutation, useQueryClient } from '@tanstack/react-query';

const closeFailedText: StaticTranslationString = {
  de: 'Chat konnte nicht geschlossen werden.',
  en: 'The chat could not be closed.',
  fr: 'Le chat n’a pas pu être fermé.',
};

/**
 * Closes a group for everyone, see `archiveChat`. It shows as closed at once and stays in the
 * list. If the server refuses, it opens again and a toast says why, with a way to
 * try again where that could help.
 */
export const useArchiveChatMutation = (): UseMutationResult<
  RouterOutputs['chat']['archiveChat'],
  TrpcError,
  RouterInputs['chat']['archiveChat'],
  unknown
> => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const queries: TrpcQueries = { trpc, queryClient };

  const mutation = useMutation(
    trpc.chat.archiveChat.mutationOptions({
      async onMutate({ chatUuid }) {
        const detailsKey = trpc.chat.chatDetails.queryKey({ chatId: chatUuid });
        await Promise.all([
          cancelChatLists(queries),
          queryClient.cancelQueries(trpc.chat.chatDetails.queryFilter({ chatId: chatUuid })),
        ]);

        const previousArchivedAt = queryClient.getQueryData(detailsKey)?.archivedAt ?? null;
        const wasArchived =
          findCachedChat(queries, (chat) => chat.id === chatUuid)?.chat.isArchived === true;
        queryClient.setQueryData(
          detailsKey,
          (details) => details && { ...details, archivedAt: new Date() },
        );
        patchCachedChat(queries, chatUuid, (chat) => ({ ...chat, isArchived: true }));
        return { previousArchivedAt, wasArchived };
      },

      onError: (error, input, context) => {
        const { chatUuid } = input;
        console.error('Failed to close the chat for everyone:', error);

        if (context !== undefined) {
          queryClient.setQueryData(
            trpc.chat.chatDetails.queryKey({ chatId: chatUuid }),
            (details) => details && { ...details, archivedAt: context.previousArchivedAt },
          );
          patchCachedChat(queries, chatUuid, (chat) => ({
            ...chat,
            isArchived: context.wasArchived,
          }));
        }

        toast.error(userErrorMessage(error, locale, chatErrorTexts, closeFailedText), {
          action: isFinalRefusal(error)
            ? undefined
            : { label: tryAgainTranslation[locale], onClick: (): void => mutation.mutate(input) },
        });
      },

      // also after a refusal: somebody else may have closed it, or taken the right to
      onSettled: (_data, _error, { chatUuid }) => {
        invalidateChatLists(queries);
        queryClient
          .invalidateQueries(trpc.chat.chatDetails.queryFilter({ chatId: chatUuid }))
          .catch(console.error);
      },
    }),
  );

  return mutation;
};
