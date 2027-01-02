import type { ChatMessage } from '@/features/chat/api/types';
import { CHAT_PAGE_SIZE } from '@/features/chat/constants';
import { mergeStoredMessage, mergeStoredMessageAcrossPages } from '@/features/chat/utils';
import { applyMessageToChatList } from '@/features/chat/utils/apply-message-to-chat-list';
import { findCachedChat, invalidateChatLists } from '@/features/chat/utils/cached-chat-lists';
import { notifyRealtimeChatMessage } from '@/features/chat/utils/realtime-message-notification';
import { addReplyToThreadSummary } from '@/features/chat/utils/thread-summary';
import { clearTyping } from '@/features/chat/utils/typing-store';
import type { TrpcQueries } from '@/trpc/client';

type Caches = Pick<TrpcQueries, 'trpc' | 'queryClient'>;

/** A cached message this client created itself and that the server has not confirmed yet. */
const isUnconfirmed = (message: ChatMessage): boolean =>
  message.isPendingOffline === true || message.status === 'CREATED';

/** The replies each cache has counted, by id, see {@link countsAsNewReply}. */
const countedReplies = new WeakMap<Caches['queryClient'], Set<string>>();

/**
 * Whether a reply still has to be counted in its thread; true once per reply. The same one
 * arrives several times, because every mounted chat screen hears the event, and because the
 * catch-up after a gap starts at the last read of the chat list and brings what came live since.
 * Its parent holds only a number, which does not say whether the reply is in it.
 */
const countsAsNewReply = (queryClient: Caches['queryClient'], replyId: string): boolean => {
  const counted = countedReplies.get(queryClient) ?? new Set<string>();
  countedReplies.set(queryClient, counted);
  if (counted.has(replyId)) return false;
  counted.add(replyId);
  return true;
};

/**
 * Puts one message into the caches of its chat — the message list pages, the thread summaries
 * and the details of an open chat — without asking the server for anything.
 */
const injectIntoChatCaches = ({
  trpc,
  queryClient,
  chatId,
  message,
  currentUserId,
}: Caches & { chatId: string; message: ChatMessage; currentUserId: string }): void => {
  // Direct TanStack cache injection for infinite messages
  queryClient.setQueryData(
    trpc.chat.infiniteMessages.infiniteQueryKey({
      chatId,
      limit: CHAT_PAGE_SIZE,
      parentId: message.parentId ?? undefined,
    }),
    (old) => {
      if (!old) return old;

      const pages = old.pages.map((page) => page.items);
      const existing = pages.flat().find((item) => item.id === message.id);

      // Our own sends carry a client-generated id that the server persists verbatim,
      // so an id hit is either the optimistic bubble of this very message or a repeat
      // of an event we already applied. Only the former needs upgrading — matching on
      // the id alone (instead of on "any optimistic message of mine") is what keeps a
      // batch of queued offline messages from all collapsing onto the first arrival.
      if (existing) {
        if (!isUnconfirmed(existing)) return old;

        const merged = mergeStoredMessageAcrossPages(pages, message, message.id);
        return {
          ...old,
          pages: old.pages.map((page, index) => ({
            ...page,
            items: merged[index] ?? page.items,
          })),
        };
      }

      return {
        ...old,
        pages: old.pages.map((page, index) =>
          index === 0 ? { ...page, items: [message, ...page.items] } : page,
        ),
      };
    },
  );

  if (
    message.parentId !== undefined &&
    message.parentId !== '' &&
    countsAsNewReply(queryClient, message.id)
  ) {
    // Update the getMessage query cache for the parent message
    queryClient.setQueryData(
      trpc.chat.getMessage.queryKey({ messageId: message.parentId }),
      (old) => {
        if (!old) return old;
        const threadSummary = addReplyToThreadSummary(
          old.threadSummary,
          old.replyCount ?? 0,
          message,
        );
        return {
          ...old,
          replyCount: (old.replyCount ?? 0) + 1,
          hasUnreadReplies: message.senderId === currentUserId ? old.hasUnreadReplies : true,
          ...(threadSummary === undefined ? {} : { threadSummary }),
        };
      },
    );

    queryClient.setQueryData(
      trpc.chat.infiniteMessages.infiniteQueryKey({
        chatId,
        limit: CHAT_PAGE_SIZE,
        parentId: undefined,
      }),
      (old) => {
        if (!old) return old;
        return {
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            items: page.items.map((item) => {
              if (item.id === message.parentId) {
                const threadSummary = addReplyToThreadSummary(
                  item.threadSummary,
                  item.replyCount ?? 0,
                  message,
                );
                return {
                  ...item,
                  replyCount: (item.replyCount ?? 0) + 1,
                  hasUnreadReplies:
                    message.senderId === currentUserId ? item.hasUnreadReplies : true,
                  ...(threadSummary === undefined ? {} : { threadSummary }),
                };
              }
              return item;
            }),
          })),
        };
      },
    );

    queryClient.setQueryData(trpc.chat.chatDetails.queryKey({ chatId }), (old) => {
      if (!old) return old;
      return {
        ...old,
        messages: old.messages.map((item) => {
          if (item.id === message.parentId) {
            return {
              ...item,
              replyCount: (item.replyCount ?? 0) + 1,
              hasUnreadReplies: message.senderId === currentUserId ? item.hasUnreadReplies : true,
            };
          }
          return item;
        }),
      };
    });
  }

  // If a system message arrives, invalidate chatDetails to refresh capabilities and status (e.g. closing/locking chat)
  if (message.type === 'SYSTEM_MSG') {
    queryClient
      .invalidateQueries(trpc.chat.chatDetails.queryFilter({ chatId }))
      .catch(console.error);
    // members joining and leaving arrive as system messages, and the details screen's
    // member list pages through its own query, see #2796
    queryClient
      .invalidateQueries(trpc.chat.getChatMemberList.infiniteQueryFilter({ chatId }))
      .catch(console.error);
  }

  // Direct TanStack cache injection for chatDetails instead of hard invalidation
  if (typeof message.parentId !== 'string' || message.parentId === '') {
    queryClient.setQueryData(trpc.chat.chatDetails.queryKey({ chatId }), (old) => {
      if (!old) return old;

      const existing = old.messages.find((item) => item.id === message.id);
      if (existing) {
        if (!isUnconfirmed(existing)) return old;
        return {
          ...old,
          messages: mergeStoredMessage(old.messages, message, message.id),
        };
      }

      return {
        ...old,
        messages: [...old.messages, message],
      };
    });
  }
};

/**
 * Applies one message the realtime stream delivered to a mounted chat screen: the typing dots
 * give way to it, the caches take it, and the chat list shows it as the last message.
 *
 * @param notify raise the foreground notification for a message landing in a chat the user is
 *   not looking at. Inside the native app Firebase does not render anything while the app is
 *   open, so this is the only signal the user gets; it is deduplicated against the FCM bridge
 *   event by message id.
 */
export const applyRealtimeMessage = ({
  trpc,
  queryClient,
  chatId,
  message,
  currentUserId,
  notify,
}: Caches & {
  chatId: string;
  message: ChatMessage;
  currentUserId: string;
  notify: boolean;
}): void => {
  // the message takes the place of its sender's dots
  if (typeof message.senderId === 'string') {
    clearTyping(chatId, message.senderId, message.parentId);
  }

  if (notify) {
    const cachedChat = findCachedChat({ trpc, queryClient }, (chat) => chat.id === chatId)?.chat;

    notifyRealtimeChatMessage({
      chatId,
      chatName: cachedChat?.name,
      isGroupChat:
        cachedChat?.chatType === undefined ? undefined : cachedChat.chatType !== 'ONE_TO_ONE',
      message,
      currentUserId,
    });
  }

  injectIntoChatCaches({ trpc, queryClient, chatId, message, currentUserId });

  if (notify) {
    // Patched instead of refetched: a refetch per message makes one announcement cost a
    // list query per online member. Only a chat missing from the list needs the server.
    const cachedChats = queryClient.getQueryData(trpc.chat.chats.queryKey({}));
    if (cachedChats !== undefined) {
      const patchedChats = applyMessageToChatList(cachedChats, chatId, message, currentUserId);
      if (patchedChats === undefined) {
        invalidateChatLists({ trpc, queryClient });
      } else {
        queryClient.setQueryData(trpc.chat.chats.queryKey({}), patchedChats);
      }
    }
  }
};

/**
 * Applies the messages a resync caught up on after a delivery gap, see #2794: into the caches
 * of their chat, and nowhere else. No notification, because a push may already have told the
 * user about them; no chat list patch, because the resync refetched the lists first, and
 * their previews and unread counts already include these messages.
 */
export const applyMissedMessages = ({
  trpc,
  queryClient,
  chatId,
  messages,
  currentUserId,
}: Caches & { chatId: string; messages: ChatMessage[]; currentUserId: string }): void => {
  for (const message of messages) {
    injectIntoChatCaches({ trpc, queryClient, chatId, message, currentUserId });
  }
};
