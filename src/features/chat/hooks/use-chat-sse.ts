'use client';
import type { ChatMessage } from '@/features/chat/api/types';
import { CHAT_PAGE_SIZE } from '@/features/chat/constants';
import { applyMessageDeletion } from '@/features/chat/hooks/use-delete-message';
import { mergeStoredMessage, mergeStoredMessageAcrossPages } from '@/features/chat/utils';
import { applyMessageToChatList } from '@/features/chat/utils/apply-message-to-chat-list';
import {
  findCachedChat,
  invalidateChatLists,
  patchCachedChat,
  removeCachedChat,
} from '@/features/chat/utils/cached-chat-lists';
import type {
  RealtimeConnection,
  RealtimeConnectionStatus,
} from '@/features/chat/utils/realtime-connection';
import { createRealtimeConnection } from '@/features/chat/utils/realtime-connection';
import { notifyRealtimeChatMessage } from '@/features/chat/utils/realtime-message-notification';
import { addReplyToThreadSummary } from '@/features/chat/utils/thread-summary';
import { clearTyping, recordTyping } from '@/features/chat/utils/typing-store';
import type { CallSignal } from '@/lib/chat-call-signal';
import { type ChatStatus } from '@/lib/prisma/enums';

import { useTRPC } from '@/trpc/client';
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import superjson from 'superjson';

import { useQuery, useQueryClient } from '@tanstack/react-query';

export interface ChatRealtimeEvent {
  type:
    | 'new_message'
    | 'message_updated'
    | 'message_deleted'
    | 'chat_read_by_admin'
    | 'chat_updated'
    | 'new_chat'
    | 'membership_revoked'
    | 'typing'
    | 'call_signal';
  chatId: string;
  senderId: string;
  /** Delivery channel override (e.g. the user's own uuid for personal events); defaults to chatId. */
  channel?: string;
  message?: ChatMessage;
  chat?: {
    status: string;
    capabilities: string[];
    /** Set when the event archives the chat (ISO date) or takes that back (null). */
    archivedAt?: string | null;
  };
  typing?: {
    name: string;
    parentId?: string | undefined;
  };
  /** Set on `call_signal`, see `CallSignal`. */
  call?: CallSignal;
}

/**
 * A cached message the client created itself and that the server has not confirmed yet.
 */
const isUnconfirmed = (message: ChatMessage): boolean =>
  message.isPendingOffline === true || message.status === 'CREATED';

// Global registry of all active chat subscribers on the client to enable multiplexing/deduplication
const activeChatSubscribers = new Map<string, Set<(event: ChatRealtimeEvent) => void>>();
const activeReconnectListeners = new Set<() => void>();
/** See {@link subscribeToCallSignals}. */
const callSignalListeners = new Set<(event: ChatRealtimeEvent) => void>();
let updateTimeout: ReturnType<typeof setTimeout> | undefined;

/**
 * Tells every subscriber to refetch, because the stream may have missed events -
 * either it was down and reconnected, or the server signalled a delivery gap.
 */
const notifyReconnectListeners = (): void => {
  for (const listener of activeReconnectListeners) {
    try {
      listener();
    } catch (error) {
      console.error('[Chat][SSE] Reconnect listener failed:', error);
    }
  }
};

const handleMessage = (event: MessageEvent): void => {
  try {
    if (typeof event.data !== 'string') return;

    const parsed = superjson.parse(event.data);
    if (parsed === null || typeof parsed !== 'object') return;

    const data = parsed as unknown as ChatRealtimeEvent;

    // Only ever on the user's own channel, which the server picks from the session, so they
    // go to the call without asking which channel that is: the user id this tab remembers
    // can be stale, and a dropped signal leaves a call hanging in "connecting".
    if (data.type === 'call_signal') {
      for (const listener of callSignalListeners) {
        try {
          listener(data);
        } catch (error) {
          console.error('[Chat][SSE] Call signal listener failed:', error);
        }
      }
      return;
    }

    // Dispatch to all listeners registered for the delivery channel. Events
    // delivered on the user's personal channel (e.g. new_chat) carry a
    // `channel` field because the client has no listener for the chat yet.
    const channel = data.channel ?? data.chatId;
    const listeners = activeChatSubscribers.get(channel);
    if (listeners) {
      for (const listener of listeners) {
        try {
          listener(data);
        } catch (error) {
          console.error('[Chat][SSE] Listener callback failed:', error);
        }
      }
    } else {
      console.warn(`[Chat][SSE] No listener registered for channel ${channel}, event dropped.`);
    }
  } catch (error) {
    console.error('[Chat][SSE] Failed to process message event:', error);
  }
};

/**
 * Connection status, published as an external store so that both chat screens can
 * render it without the hook having to write state from an effect.
 */
let connectionStatus: RealtimeConnectionStatus = 'connecting';
const statusListeners = new Set<() => void>();

const subscribeToStatus = (listener: () => void): (() => void) => {
  statusListeners.add(listener);
  return (): void => {
    statusListeners.delete(listener);
  };
};

const getStatusSnapshot = (): RealtimeConnectionStatus => connectionStatus;
/** The server renders no stream at all, so it is always still connecting. */
const getServerStatusSnapshot = (): RealtimeConnectionStatus => 'connecting';

/**
 * The single stream shared by every mounted chat screen.
 *
 * Both `/app/chat` and `/app/chat/<id>` subscribe through this module, and the overview
 * stays mounted behind the detail view, so one multiplexed connection covering the union
 * of their chat ids is both cheaper and the only way a chat opened from the list does not
 * race its own subscription. Created lazily: the module is imported during SSR, where
 * there is no `EventSource` to build.
 */
let connection: RealtimeConnection | undefined;

const getConnection = (): RealtimeConnection => {
  connection ??= createRealtimeConnection({
    logPrefix: '[Chat][SSE]',
    onEvent: handleMessage,
    onResync: notifyReconnectListeners,
    onStatusChange: (status): void => {
      connectionStatus = status;
      for (const listener of statusListeners) {
        listener();
      }
    },
  });
  return connection;
};

function updateGlobalEventSource(currentUser: string): void {
  if (updateTimeout) {
    clearTimeout(updateTimeout);
  }

  // Coalesced to the end of the tick: mounting a screen registers its channels one by
  // one, and reconnecting for each intermediate set would drop events on every step.
  updateTimeout = setTimeout(() => {
    const allSubscribedIds = [...activeChatSubscribers.keys()]
      .map((id) => id.trim())
      .filter(Boolean);

    if (currentUser.trim() === '' || allSubscribedIds.length === 0) {
      getConnection().setUrl(undefined);
      return;
    }

    // The engine reconnects only when the URL actually changes, so an unchanged
    // subscription set costs nothing.
    getConnection().setUrl(`/api/chat/sse?chatIds=${allSubscribedIds.sort().join(',')}`);
  }, 0);
}

const keepStreamOpen = (): void => {};

/**
 * Hands every call signal on the stream to `listener`, and keeps the shared stream open while
 * registered, through a placeholder on the user's personal channel.
 *
 * @returns the unsubscribe function
 */
export const subscribeToCallSignals = (
  currentUser: string,
  listener: (event: ChatRealtimeEvent) => void,
): (() => void) => {
  callSignalListeners.add(listener);
  let listeners = activeChatSubscribers.get(currentUser);
  if (!listeners) {
    listeners = new Set();
    activeChatSubscribers.set(currentUser, listeners);
  }
  listeners.add(keepStreamOpen);
  updateGlobalEventSource(currentUser);

  return (): void => {
    callSignalListeners.delete(listener);
    const current = activeChatSubscribers.get(currentUser);
    current?.delete(keepStreamOpen);
    if (current?.size === 0) activeChatSubscribers.delete(currentUser);
    updateGlobalEventSource(currentUser);
  };
};

export interface ChatRealtimeSync {
  /** Whether live updates are actually arriving; drives the live-sync indicator. */
  status: RealtimeConnectionStatus;
  /** Drops the shared stream and opens a fresh one, then refetches. */
  reconnect: () => void;
}

export const useChatSSE = (chatIds: string[]): ChatRealtimeSync => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: currentUser } = useQuery(trpc.chat.user.queryOptions({}));

  const status = useSyncExternalStore(
    subscribeToStatus,
    getStatusSnapshot,
    getServerStatusSnapshot,
  );

  const reconnect = useCallback((): void => {
    getConnection().reconnect();
  }, []);

  const validChatIds = chatIds.map((id) => id.trim()).filter(Boolean);
  const chatIdsString = validChatIds.sort().join(',');

  useEffect(() => {
    if (typeof currentUser !== 'string' || currentUser.trim() === '') {
      return;
    }

    const ids = chatIdsString.split(',').filter(Boolean);

    const listener = (data: ChatRealtimeEvent): void => {
      if (data.type === 'new_chat') {
        invalidateChatLists({ trpc, queryClient });
        // also a chat the user had hidden and that came back, whose details still say so
        queryClient
          .invalidateQueries(trpc.chat.chatDetails.queryFilter({ chatId: data.chatId }))
          .catch(console.error);
        return;
      }

      // The user left or was removed from the chat, possibly on another device: drop it from
      // the overview, and let an open chat view find out through the refetch that fails.
      if (data.type === 'membership_revoked') {
        removeCachedChat({ trpc, queryClient }, data.chatId);
        invalidateChatLists({ trpc, queryClient });
        queryClient
          .invalidateQueries(trpc.chat.chatDetails.queryFilter({ chatId: data.chatId }))
          .catch(console.error);
        return;
      }

      if (data.type === 'chat_read_by_admin') {
        queryClient
          .invalidateQueries(
            trpc.chat.infiniteMessages.infiniteQueryFilter({ chatId: data.chatId }),
          )
          .catch(console.error);
        queryClient
          .invalidateQueries(trpc.chat.chatDetails.queryFilter({ chatId: data.chatId }))
          .catch(console.error);
        invalidateChatLists({ trpc, queryClient });
        return;
      }

      if (data.type === 'chat_updated' && data.chat) {
        const updatedChatStatus = data.chat.status as ChatStatus;
        const updatedCapabilities = data.chat.capabilities;
        const detailsKey = trpc.chat.chatDetails.queryKey({ chatId: data.chatId });
        const { archivedAt } = data.chat;
        // missing where the event says nothing about it; the details then keep what they had
        const archived =
          archivedAt === undefined
            ? {}
            : { archivedAt: archivedAt === null ? null : new Date(archivedAt) };
        // a chat that was or is now closed for everyone is asked for again, as a server from
        // before `archivedAt` was sent reopens one without saying so
        const wasArchived = Boolean(queryClient.getQueryData(detailsKey)?.archivedAt);
        queryClient.setQueryData(detailsKey, (old) => {
          if (!old) return old;
          return {
            ...old,
            status: updatedChatStatus,
            capabilities: updatedCapabilities,
            ...archived,
          };
        });
        patchCachedChat({ trpc, queryClient }, data.chatId, (chat) => ({
          ...chat,
          status: updatedChatStatus,
          ...(archivedAt === undefined ? {} : { isArchived: archivedAt !== null }),
        }));
        if (wasArchived || typeof archivedAt === 'string') {
          queryClient.invalidateQueries({ queryKey: detailsKey }).catch(console.error);
        }
        invalidateChatLists({ trpc, queryClient });
        return;
      }

      if (data.type === 'typing') {
        if (data.typing && data.senderId !== currentUser) {
          recordTyping(data.chatId, data.senderId, data.typing.name, data.typing.parentId);
        }
        return;
      }

      if (!data.message) {
        return;
      }
      const message = data.message;

      if (data.type === 'new_message') {
        // the message takes the place of its sender's dots
        if (typeof message.senderId === 'string') {
          clearTyping(data.chatId, message.senderId, message.parentId);
        }

        // Raise a foreground notification for messages landing in a chat the user
        // is not currently looking at. Inside the native app Firebase does not
        // render anything while the app is open, so this is the only signal the
        // user gets; de-duplicated against the FCM bridge event by message id.
        const cachedChat = findCachedChat(
          { trpc, queryClient },
          (chat) => chat.id === data.chatId,
        )?.chat;

        notifyRealtimeChatMessage({
          chatId: data.chatId,
          chatName: cachedChat?.name,
          isGroupChat:
            cachedChat?.chatType === undefined ? undefined : cachedChat.chatType !== 'ONE_TO_ONE',
          message,
          currentUserId: currentUser,
        });

        // Direct TanStack cache injection for infinite messages
        queryClient.setQueryData(
          trpc.chat.infiniteMessages.infiniteQueryKey({
            chatId: data.chatId,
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

        // Patched instead of refetched: a refetch per message makes one announcement cost a
        // list query per online member. Only a chat missing from the list needs the server.
        const cachedChats = queryClient.getQueryData(trpc.chat.chats.queryKey({}));
        if (cachedChats !== undefined) {
          const patchedChats = applyMessageToChatList(
            cachedChats,
            data.chatId,
            message,
            currentUser,
          );
          if (patchedChats === undefined) {
            invalidateChatLists({ trpc, queryClient });
          } else {
            queryClient.setQueryData(trpc.chat.chats.queryKey({}), patchedChats);
          }
        }

        if (message.parentId !== undefined && message.parentId !== '') {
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
                hasUnreadReplies: message.senderId === currentUser ? old.hasUnreadReplies : true,
                ...(threadSummary === undefined ? {} : { threadSummary }),
              };
            },
          );

          queryClient.setQueryData(
            trpc.chat.infiniteMessages.infiniteQueryKey({
              chatId: data.chatId,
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
                          message.senderId === currentUser ? item.hasUnreadReplies : true,
                        ...(threadSummary === undefined ? {} : { threadSummary }),
                      };
                    }
                    return item;
                  }),
                })),
              };
            },
          );

          queryClient.setQueryData(
            trpc.chat.chatDetails.queryKey({ chatId: data.chatId }),
            (old) => {
              if (!old) return old;
              return {
                ...old,
                messages: old.messages.map((item) => {
                  if (item.id === message.parentId) {
                    return {
                      ...item,
                      replyCount: (item.replyCount ?? 0) + 1,
                      hasUnreadReplies:
                        message.senderId === currentUser ? item.hasUnreadReplies : true,
                    };
                  }
                  return item;
                }),
              };
            },
          );
        }

        // If a system message arrives, invalidate chatDetails to refresh capabilities and status (e.g. closing/locking chat)
        if (message.type === 'SYSTEM_MSG') {
          queryClient
            .invalidateQueries(trpc.chat.chatDetails.queryFilter({ chatId: data.chatId }))
            .catch(console.error);
          // members joining and leaving arrive as system messages, and the details screen's
          // member list pages through its own query, see #2796
          queryClient
            .invalidateQueries(
              trpc.chat.getChatMemberList.infiniteQueryFilter({ chatId: data.chatId }),
            )
            .catch(console.error);
        }

        // Direct TanStack cache injection for chatDetails instead of hard invalidation
        if (typeof message.parentId !== 'string' || message.parentId === '') {
          queryClient.setQueryData(
            trpc.chat.chatDetails.queryKey({ chatId: data.chatId }),
            (old) => {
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
            },
          );
        }
      }

      if (data.type === 'message_deleted') {
        const deletedAt = new Date(message.deletedAt ?? Date.now());
        applyMessageDeletion(
          { trpc, queryClient },
          {
            chatId: data.chatId,
            messageId: message.id,
            parentId: message.parentId,
            deletedAt: Number.isNaN(deletedAt.getTime()) ? new Date() : deletedAt,
          },
        );
        return;
      }

      if (data.type === 'message_updated') {
        // Invalidate the message query to get the updated content
        queryClient
          .invalidateQueries(
            trpc.chat.infiniteMessages.infiniteQueryFilter({
              chatId: data.chatId,
              limit: CHAT_PAGE_SIZE,
              parentId: message.parentId ?? undefined,
            }),
          )
          .catch(console.error);
        // An open thread's parent and the quoted-message preview read the same message
        // from `getMessage`, which no list refetch reaches.
        queryClient
          .invalidateQueries(trpc.chat.getMessage.queryFilter({ messageId: message.id }))
          .catch(console.error);
        // a forum post that was edited, hidden or shown again; its page reads it from the forum
        queryClient
          .invalidateQueries(
            trpc.forum.getForumPost.queryFilter({ postId: message.parentId ?? message.id }),
          )
          .catch(console.error);
      }
    };

    // Register listener for each chat channel
    for (const chatId of ids) {
      let listeners = activeChatSubscribers.get(chatId);
      if (!listeners) {
        listeners = new Set();
        activeChatSubscribers.set(chatId, listeners);
      }
      listeners.add(listener);
    }

    const reconnectListener = (): void => {
      invalidateChatLists({ trpc, queryClient });
      // Without an argument, because the gap could have covered any message: an open
      // thread's parent and the quoted-message preview read from `getMessage`, whose
      // only realtime update is the reply-count patch below. Missing that would leave
      // them stale for the full 5 minute `staleTime`.
      queryClient.invalidateQueries(trpc.chat.getMessage.pathFilter()).catch(console.error);
      // the composers no longer poll the flags, this is how they notice a change
      queryClient.invalidateQueries(trpc.chat.getFeatureFlags.pathFilter()).catch(console.error);
      for (const chatId of ids) {
        queryClient
          .invalidateQueries(trpc.chat.infiniteMessages.infiniteQueryFilter({ chatId }))
          .catch(console.error);
        queryClient
          .invalidateQueries(trpc.chat.chatDetails.queryFilter({ chatId }))
          .catch(console.error);
      }
    };
    activeReconnectListeners.add(reconnectListener);

    // Also register listener for currentUser to receive personal / direct notifications
    let userListeners = activeChatSubscribers.get(currentUser);
    if (!userListeners) {
      userListeners = new Set();
      activeChatSubscribers.set(currentUser, userListeners);
    }
    userListeners.add(listener);

    // Trigger update of global event source
    updateGlobalEventSource(currentUser);

    return (): void => {
      // Unregister listener for each chat channel
      for (const chatId of ids) {
        const listeners = activeChatSubscribers.get(chatId);
        if (listeners) {
          listeners.delete(listener);
          if (listeners.size === 0) {
            activeChatSubscribers.delete(chatId);
          }
        }
      }

      // Also unregister listener for currentUser
      const activeUserListeners = activeChatSubscribers.get(currentUser);
      if (activeUserListeners) {
        activeUserListeners.delete(listener);
        if (activeUserListeners.size === 0) {
          activeChatSubscribers.delete(currentUser);
        }
      }

      activeReconnectListeners.delete(reconnectListener);

      // Trigger update of global event source after unregistering
      updateGlobalEventSource(currentUser);
    };
  }, [chatIdsString, currentUser, queryClient, trpc]);

  return { status, reconnect };
};
