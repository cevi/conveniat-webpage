'use client';
import { findCachedChat, invalidateChatLists } from '@/features/chat/utils/cached-chat-lists';
import { useServiceWorkerListener } from '@/hooks/use-service-worker-listener';
import { useTRPC } from '@/trpc/client';
import type { AppRouter } from '@/trpc/routers/_app';
import { isPushedMessageCached } from '@/utils/push-query-refresher';
import type { TRPCClientErrorLike } from '@trpc/client';
import type { inferProcedureOutput } from '@trpc/server';
import { useCallback, useEffect } from 'react';

import type { UseQueryResult, UseSuspenseQueryResult } from '@tanstack/react-query';
import { useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';

interface PushBroadcast {
  /** Chat the forwarded push message belongs to, when it could be derived. */
  chatId: string | undefined;
  /** The message the push announces, when the push carries one. */
  messageId: string | undefined;
}

/**
 * Extracts the notification broadcast the service worker forwards for incoming
 * Web Push messages (`{ type: 'notification', data: <push payload> }`).
 *
 * Returns `undefined` for every other service worker message (offline download
 * progress, PUSH_NAVIGATE, GET_CLIENT_URL, ...), so query invalidation only
 * runs for actual push messages.
 */
const parsePushBroadcast = (event: MessageEvent): PushBroadcast | undefined => {
  const eventData = event.data as
    { type?: string; data?: { data?: { url?: string; messageId?: string } } } | undefined;
  if (eventData?.type !== 'notification') return undefined;

  const data = eventData.data?.data;
  const url = data?.url;
  const chatId = typeof url === 'string' ? /\/app\/chat\/([^/?#]+)/.exec(url)?.[1] : undefined;
  const messageId = typeof data?.messageId === 'string' ? data.messageId : undefined;
  return { chatId, messageId };
};

export const useChats = (): UseQueryResult<
  inferProcedureOutput<AppRouter['chat']['chats']>,
  TRPCClientErrorLike<AppRouter>
> => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const handleMessage = useCallback(
    (event: MessageEvent): void => {
      const broadcast = parsePushBroadcast(event);
      if (!broadcast) return;

      const { chatId, messageId } = broadcast;
      // The stream delivers the message itself: a push announcing one the cache already
      // holds is no news the list refetches for, see #2792.
      if (
        chatId !== undefined &&
        messageId !== undefined &&
        isPushedMessageCached({ trpc, queryClient }, chatId, messageId)
      ) {
        return;
      }
      // Nor does the list refetch when its copy of the chat already ends in the pushed
      // message; a chat missing from it, or ending in another one, leaves the push
      // unannounced there.
      if (
        messageId !== undefined &&
        findCachedChat({ trpc, queryClient }, (chat) => chat.id === chatId)?.chat.lastMessage
          ?.id === messageId
      ) {
        return;
      }

      console.log(
        `[Chat][WebPush] Service worker forwarded a push message (chat: ${chatId ?? 'unknown'}), refreshing chat list...`,
      );
      invalidateChatLists({ trpc, queryClient });
    },
    [queryClient, trpc],
  );

  useServiceWorkerListener(handleMessage);

  return useQuery(
    trpc.chat.chats.queryOptions(
      {},
      {
        // short stale time + refetch on mount: navigating to the chat overview
        // renders the persisted list right away and revalidates it in the
        // background, so the list is never both cached and permanently outdated
        staleTime: 1000 * 60,
        gcTime: 1000 * 60 * 60 * 24 * 7,

        refetchOnMount: true,
        refetchOnWindowFocus: false,
        placeholderData: (previousData) => previousData,
      },
    ),
  );
};

/** how often the hidden chats are fetched again while the user looks at them */
export const HIDDEN_CHATS_REFRESH_MS = 60_000;

/**
 * The chats the user hid from their list, see `hideChat`. `useChats` keeps them fresh on a push,
 * but a muted chat sends none and the stream covers only the visible chats. So they are fetched
 * again when the user opens them, and regularly while they are open.
 *
 * @param isVisible whether the user is looking at the hidden chats
 */
export const useHiddenChats = (
  isVisible: boolean = false,
): UseQueryResult<
  inferProcedureOutput<AppRouter['chat']['hiddenChats']>,
  TRPCClientErrorLike<AppRouter>
> => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isVisible) return;
    queryClient.invalidateQueries(trpc.chat.hiddenChats.pathFilter()).catch(console.error);
  }, [isVisible, queryClient, trpc]);

  return useQuery(
    trpc.chat.hiddenChats.queryOptions(
      {},
      {
        // see `useChats`
        staleTime: 1000 * 60,
        gcTime: 1000 * 60 * 60 * 24 * 7,
        refetchOnMount: true,
        refetchOnWindowFocus: isVisible,
        refetchInterval: isVisible ? HIDDEN_CHATS_REFRESH_MS : false,
        refetchIntervalInBackground: false,
        placeholderData: (previousData) => previousData,
      },
    ),
  );
};

/**
 * Brings an open chat view up to date (message list + chat details) when the service
 * worker forwards a push message for that chat. This is the fallback that keeps an open
 * chat up to date when the SSE stream is not delivering; a push whose message the stream
 * already put in the cache invalidates nothing, see #2792.
 */
const useRefetchChatOnPushBroadcast = (chatId: string): void => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const handleMessage = useCallback(
    (event: MessageEvent): void => {
      const broadcast = parsePushBroadcast(event);
      if (!broadcast) return;
      if (broadcast.chatId !== undefined && broadcast.chatId !== chatId) {
        console.log(
          `[Chat][WebPush] Forwarded push targets chat ${broadcast.chatId}, ignoring it for open chat ${chatId}.`,
        );
        return;
      }
      if (
        broadcast.messageId !== undefined &&
        isPushedMessageCached({ trpc, queryClient }, chatId, broadcast.messageId)
      ) {
        return;
      }
      console.log(
        `[Chat][WebPush] Forwarded push for open chat ${chatId}, refetching messages and chat details...`,
      );
      queryClient
        .invalidateQueries(trpc.chat.chatDetails.queryFilter({ chatId }))
        .catch(console.error);
      queryClient
        .invalidateQueries(trpc.chat.infiniteMessages.infiniteQueryFilter({ chatId }))
        .catch(console.error);
    },
    [queryClient, trpc, chatId],
  );

  useServiceWorkerListener(handleMessage);
};

export const useChatDetail = (
  chatId: string,
): UseQueryResult<
  inferProcedureOutput<AppRouter['chat']['chatDetails']>,
  TRPCClientErrorLike<AppRouter>
> => {
  const trpc = useTRPC();
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;

  useRefetchChatOnPushBroadcast(chatId);

  return useQuery(
    trpc.chat.chatDetails.queryOptions(
      { chatId },
      {
        enabled: chatId !== '',
        // see `useChats`: render the cached chat instantly, refresh in background
        staleTime: 1000 * 60,
        gcTime: 1000 * 60 * 60 * 24 * 7,

        refetchOnMount: true,
        refetchOnWindowFocus: false,
        refetchInterval: isOnline ? 300_000 : false,
        placeholderData: (previousData) => previousData,
        // NOT_FOUND means the user is not (or no longer) a member; retrying cannot change that
        // and would keep a removed member looking at the chat for several more seconds.
        retry: (failureCount, error) => error.data?.code !== 'NOT_FOUND' && failureCount < 3,
      },
    ),
  );
};

export const useSuspenseChatDetail = (
  chatId: string,
): UseSuspenseQueryResult<
  inferProcedureOutput<AppRouter['chat']['chatDetails']>,
  TRPCClientErrorLike<AppRouter>
> => {
  const trpc = useTRPC();
  useRefetchChatOnPushBroadcast(chatId);

  return useSuspenseQuery(
    trpc.chat.chatDetails.queryOptions(
      { chatId },
      {
        refetchInterval: 300_000,
        refetchOnMount: true,
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
        refetchIntervalInBackground: false,

        staleTime: 1000 * 60 * 5,
      },
    ),
  );
};
