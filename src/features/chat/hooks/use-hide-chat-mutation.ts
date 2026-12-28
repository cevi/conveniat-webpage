'use client';

import { toast } from '@/components/ui/toast';
import type { ChatWithMessagePreview } from '@/features/chat/types/api-dto-types';
import {
  cancelChatLists,
  findCachedChat,
  invalidateChatLists,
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

import type { QueryClient, UseMutationResult } from '@tanstack/react-query';
import { useMutation, useQueryClient } from '@tanstack/react-query';

const hideFailedText: StaticTranslationString = {
  de: 'Chat konnte nicht ausgeblendet werden.',
  en: 'The chat could not be hidden.',
  fr: 'Le chat n’a pas pu être masqué.',
};

const unhideFailedText: StaticTranslationString = {
  de: 'Chat konnte nicht eingeblendet werden.',
  en: 'The chat could not be unhidden.',
  fr: 'Le chat n’a pas pu être réaffiché.',
};

interface DisplacedChat {
  chat: ChatWithMessagePreview;
  isHidden: boolean;
}

/**
 * The chats moved into a list that was not loaded yet, by chat id. They are in neither cached
 * list, and are kept here so an undo can still bring them back. They stay out of the query cache,
 * where a list with one chat in it would look complete.
 */
const displacedChats = new WeakMap<QueryClient, Map<string, DisplacedChat>>();

const getDisplacedChats = (queryClient: QueryClient): Map<string, DisplacedChat> => {
  const displaced = displacedChats.get(queryClient) ?? new Map<string, DisplacedChat>();
  displacedChats.set(queryClient, displaced);
  return displaced;
};

/** The entry of a displaced chat, until the list it belongs to has loaded and knows better. */
const findDisplacedChat = (
  { trpc, queryClient }: TrpcQueries,
  chatId: string,
): DisplacedChat | undefined => {
  const displaced = getDisplacedChats(queryClient);
  const entry = displaced.get(chatId);
  if (entry === undefined) return undefined;
  const listKey = entry.isHidden
    ? trpc.chat.hiddenChats.queryKey({})
    : trpc.chat.chats.queryKey({});
  if (queryClient.getQueryData(listKey) === undefined) return entry;
  displaced.delete(chatId);
  return undefined;
};

/** Puts a chat where the list's order, the latest first, has it; once, if it is there already. */
const insertByDate = (
  chats: ChatWithMessagePreview[],
  chat: ChatWithMessagePreview,
): ChatWithMessagePreview[] => {
  if (chats.some((c) => c.id === chat.id)) return chats;
  const lastUpdate = new Date(chat.lastUpdate).getTime();
  const index = chats.findIndex((c) => new Date(c.lastUpdate).getTime() <= lastUpdate);
  return index === -1 ? [...chats, chat] : chats.toSpliced(index, 0, chat);
};

/** Hiding drops the user's own pin and unread mark and keeps the mute, as `hideChat` does. */
const asHidden = (chat: ChatWithMessagePreview): ChatWithMessagePreview => ({
  ...chat,
  isPinnedByMe: false,
  isPinned: chat.isPinnedForEveryone === true,
  isMarkedUnread: false,
});

/**
 * Moves one chat from the user's list to the hidden ones or back, and touches no other chat, so
 * what the stream changed in the meantime stays.
 */
const moveCachedChat = (
  { trpc, queryClient }: TrpcQueries,
  { chatId, hidden, chat }: { chatId: string; hidden: boolean; chat: ChatWithMessagePreview },
): void => {
  const chatsKey = trpc.chat.chats.queryKey({});
  const hiddenChatsKey = trpc.chat.hiddenChats.queryKey({});
  queryClient.setQueryData(hidden ? chatsKey : hiddenChatsKey, (chats) =>
    chats?.filter((c) => c.id !== chatId),
  );
  if (hidden) {
    queryClient.setQueryData(
      hiddenChatsKey,
      (chats) => chats && [chat, ...chats.filter((c) => c.id !== chatId)],
    );
  } else {
    queryClient.setQueryData(chatsKey, (chats) => chats && insertByDate(chats, chat));
  }

  const displaced = getDisplacedChats(queryClient);
  const destinationKey = hidden ? hiddenChatsKey : chatsKey;
  if (queryClient.getQueryData(destinationKey) === undefined) {
    displaced.set(chatId, { chat, isHidden: hidden });
  } else {
    displaced.delete(chatId);
  }
};

const setDetailsHidden = (
  { trpc, queryClient }: TrpcQueries,
  chatId: string,
  isHidden: boolean,
): void => {
  queryClient.setQueryData(
    trpc.chat.chatDetails.queryKey({ chatId }),
    (details) => details && { ...details, isHidden },
  );
};

/**
 * Hides a chat from the user's own list, or puts it back, and shows it at once. If the server
 * refuses, only that chat moves back, and a toast says why, with a way to try again where that
 * could help.
 */
export const useHideChatMutation = (): UseMutationResult<
  RouterOutputs['chat']['hideChat'],
  TrpcError,
  RouterInputs['chat']['hideChat'],
  unknown
> => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const queries: TrpcQueries = { trpc, queryClient };

  const mutation = useMutation(
    trpc.chat.hideChat.mutationOptions({
      // one after the other: an undo tapped right away must not overtake the hide it takes back
      scope: { id: 'hide-chat' },

      async onMutate({ chatId, hidden }) {
        await Promise.all([
          cancelChatLists(queries),
          queryClient.cancelQueries(trpc.chat.chatDetails.queryFilter({ chatId })),
        ]);

        const previous =
          findCachedChat(queries, (chat) => chat.id === chatId) ??
          findDisplacedChat(queries, chatId);
        if (previous !== undefined && previous.isHidden !== hidden) {
          const chat = hidden ? asHidden(previous.chat) : previous.chat;
          moveCachedChat(queries, { chatId, hidden, chat });
        }
        setDetailsHidden(queries, chatId, hidden);
        return { previous };
      },

      onError: (error, input, context) => {
        const { chatId, hidden } = input;
        console.error('Failed to change whether a chat is hidden:', error);

        const previous = context?.previous;
        if (previous !== undefined && previous.isHidden !== hidden) {
          moveCachedChat(queries, { chatId, hidden: previous.isHidden, chat: previous.chat });
        }
        setDetailsHidden(queries, chatId, previous?.isHidden ?? !hidden);

        const fallback = hidden ? hideFailedText : unhideFailedText;
        toast.error(userErrorMessage(error, locale, chatErrorTexts, fallback), {
          action: isFinalRefusal(error)
            ? undefined
            : { label: tryAgainTranslation[locale], onClick: (): void => mutation.mutate(input) },
        });
      },

      onSettled: (_data, _error, { chatId }) => {
        // an undo still waiting has already moved the chat back; its own answer fetches the lists
        const isLast =
          queryClient.isMutating({ mutationKey: trpc.chat.hideChat.mutationKey() }) === 1;
        if (!isLast) return;
        invalidateChatLists(queries);
        queryClient
          .invalidateQueries(trpc.chat.chatDetails.queryFilter({ chatId }))
          .catch(console.error);
      },
    }),
  );

  return mutation;
};
