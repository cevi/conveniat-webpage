import type { ChatMessage } from '@/features/chat/api/types';
import { CHAT_PAGE_SIZE } from '@/features/chat/constants';
import { isMessageDeleted } from '@/features/chat/utils/message-deletion';
import type { TrpcQueries } from '@/trpc/client';
import type { QueryClient, QueryKey } from '@tanstack/react-query';

/** One reaction somebody added to a message or took back. */
export interface ReactionChange {
  emoji: string;
  userId: string;
  userName: string;
  added: boolean;
}

/** The message with the change applied; the same object when it already shows it. */
const withReaction = (
  message: ChatMessage,
  { emoji, userId, userName, added }: ReactionChange,
): ChatMessage => {
  // the deletion removed its reactions, and a late event must not bring one back
  if (isMessageDeleted(message)) return message;
  const reactions = message.reactions ?? [];
  const isShown = reactions.some((item) => item.emoji === emoji && item.userId === userId);
  if (isShown === added) return message;
  return {
    ...message,
    reactions: added
      ? [...reactions, { emoji, userId, userName }]
      : reactions.filter((item) => item.emoji !== emoji || item.userId !== userId),
  };
};

/**
 * Runs `patch` on a cached query. While the query is loading it waits for the answer, which may
 * have been read before the change and would overwrite it. A query marked stale is asked for
 * again instead, because a patch would mark it fresh with whatever else it still misses.
 */
const patchOnceLoaded = (queryClient: QueryClient, queryKey: QueryKey, patch: () => void): void => {
  const cache = queryClient.getQueryCache();
  const query = cache.find({ queryKey });
  if (query === undefined) return;

  const apply = (): void => {
    if (query.state.isInvalidated) {
      queryClient.invalidateQueries({ queryKey, exact: true }).catch(console.error);
    } else {
      patch();
    }
  };
  if (query.state.fetchStatus === 'idle') {
    apply();
    return;
  }
  const unsubscribe = cache.subscribe((event) => {
    if (event.query !== query) return;
    if (event.type === 'removed') {
      unsubscribe();
    } else if (query.state.fetchStatus === 'idle') {
      unsubscribe();
      apply();
    }
  });
};

/**
 * Applies a reaction the realtime stream delivered to the caches that show it: the conversation
 * or thread the message is in, and the single message a thread root reads. Nothing is asked for
 * again, since a refetch walks every loaded page and every viewer of the chat would do it, #2181.
 * Applying it twice changes nothing, since every mounted chat screen hears the event.
 */
export const applyMessageReaction = (
  { trpc, queryClient }: TrpcQueries,
  {
    chatId,
    messageId,
    parentId,
    reaction,
  }: {
    chatId: string;
    messageId: string;
    parentId?: string | undefined;
    reaction: ReactionChange;
  },
): void => {
  const listKey = trpc.chat.infiniteMessages.infiniteQueryKey({
    chatId,
    limit: CHAT_PAGE_SIZE,
    parentId,
  });
  patchOnceLoaded(queryClient, listKey, () => {
    queryClient.setQueryData(listKey, (old) => {
      if (!old) return old;
      const pages = old.pages.map((page) => {
        const items = page.items.map((item) =>
          item.id === messageId ? withReaction(item, reaction) : item,
        );
        return items.some((item, index) => item !== page.items[index]) ? { ...page, items } : page;
      });
      return pages.some((page, index) => page !== old.pages[index]) ? { ...old, pages } : old;
    });
  });

  const messageKey = trpc.chat.getMessage.queryKey({ messageId });
  patchOnceLoaded(queryClient, messageKey, () => {
    queryClient.setQueryData(messageKey, (old) =>
      old === undefined ? old : withReaction(old, reaction),
    );
  });
};
