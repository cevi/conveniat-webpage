import type { ChatMessage } from '@/features/chat/api/types';
import { useAdminRealtimeConnection } from '@/features/chat/hooks/use-admin-realtime-connection';
import type { ChatWithMessagePreview } from '@/features/chat/types/api-dto-types';
import { generateMessageId, mergeStoredMessage } from '@/features/chat/utils';
import {
  playAlertRingTone,
  playMessageTone,
  unlockNotificationSounds,
} from '@/features/chat/utils/notification-sounds';
import type { RealtimeConnectionStatus } from '@/features/chat/utils/realtime-connection';
import type { ChatImageDetails } from '@/lib/chat-images';
import { SYSTEM_MSG_TYPE_EMERGENCY_ALERT, SYSTEM_SENDER_ID } from '@/lib/chat-shared';
import type { ChatRealtimeEvent } from '@/lib/db/chat-pubsub';
import { ChatStatus, MessageEventType, MessageType } from '@/lib/prisma/enums';
import { useTRPC } from '@/trpc/client';
import { useCallback, useEffect, useRef } from 'react';
import superjson from 'superjson';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

/**
 * Whether a realtime event is the system message that marks the creation of a
 * new emergency alert chat.
 */
const isEmergencyAlertCreationEvent = (chatEvent: ChatRealtimeEvent): boolean => {
  if (chatEvent.type !== 'new_message') return false;
  if (chatEvent.message?.type !== (MessageType.SYSTEM_MSG as string)) return false;
  const payload = chatEvent.message.messagePayload;
  if (typeof payload !== 'object' || payload === null) return false;
  return (
    (payload as Record<string, unknown>)['system_msg_type'] === SYSTEM_MSG_TYPE_EMERGENCY_ALERT
  );
};

interface UseAdminChatManagementOptions {
  /** Whether the user handles the alerts; whoever only reads one does not mark it as read. */
  canHandle: boolean;
  selectedChatId: string | undefined | null;
  showClosed: boolean;
  debouncedSearch: string;
  locale: string;
}

export const useAdminChatManagement = ({
  canHandle,
  selectedChatId,
  showClosed,
  debouncedSearch,
  locale,
}: UseAdminChatManagementOptions): {
  /** The open chats, those with the latest message first. */
  chats: ChatWithMessagePreview[];
  /** The closed ones, `undefined` until `showClosed` asked for them. */
  closedChats: ChatWithMessagePreview[] | undefined;
  /** The selected chat, whether or not the search finds it. */
  selectedChat: ChatWithMessagePreview | undefined;
  messages: ChatMessage[];
  currentUserId: string | undefined;
  loadingChats: boolean;
  loadingMessages: boolean;
  sending: boolean;
  isClosing: boolean;
  isReopening: boolean;
  /** Health of the realtime stream that feeds this view. */
  realtimeStatus: RealtimeConnectionStatus;
  /** Timestamp of the last signal received from the realtime stream. */
  lastSignalAt: number | undefined;
  /** Forces a fresh realtime connection and refetches the view. */
  reconnectRealtime: () => void;
  fetchChats: () => Promise<void>;
  sendMessage: (content: string, type?: MessageType, image?: ChatImageDetails) => Promise<void>;
  closeChat: () => Promise<void>;
  reopenChat: () => Promise<void>;
} => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const search = debouncedSearch || undefined;
  const {
    data: openAndSelectedChats = [],
    isLoading: loadingChats,
    refetch: refetchChats,
  } = useQuery(
    trpc.admin.listAlertChats.queryOptions(
      {
        status: ChatStatus.OPEN,
        search,
        includeId: selectedChatId ?? undefined,
      },
      {
        placeholderData: (previousData) => previousData,
        // The dashboard widget of the admin panel and the Einsatzzentrale of the app restore this
        // list from the persisted cache. With the default five minutes that restored list counts
        // as fresh, so a screen kept counting an alert that was closed elsewhere a moment ago.
        // An open alert count has to come from the server; offline, the restored list stays.
        staleTime: 0,
      },
    ),
  );

  const {
    data: closedChats,
    isLoading: loadingClosedChats,
    refetch: refetchClosedChats,
  } = useQuery(
    trpc.admin.listAlertChats.queryOptions(
      { status: ChatStatus.CLOSED, search },
      { enabled: showClosed, placeholderData: (previousData) => previousData, staleTime: 0 },
    ),
  );

  const chats = openAndSelectedChats.filter((chat) => chat.status === ChatStatus.OPEN);
  const selectedChat = [...openAndSelectedChats, ...(closedChats ?? [])].find(
    (chat) => chat.id === selectedChatId,
  );

  const { data: messagesData, isLoading: loadingMessages } = useQuery(
    trpc.admin.getChatMessages.queryOptions(
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      { chatId: selectedChatId! },
      {
        enabled: typeof selectedChatId === 'string' && selectedChatId !== '',
        // TODO:
        //   - Refetch perodically or rely on invalidation?
      },
    ),
  );

  const { mutate: markChatAsRead } = useMutation(
    trpc.admin.markChatAsRead.mutationOptions({
      networkMode: 'online', // a receipt holds offline, see `useMessageReadStatus`
      onMutate({ chatId }) {
        queryClient.setQueriesData(
          trpc.admin.listAlertChats.queryFilter(),
          (oldChats?: ChatWithMessagePreview[]) => {
            if (!oldChats) return oldChats;
            return oldChats.map((chat) =>
              chat.id === chatId ? { ...chat, unreadCount: 0 } : chat,
            );
          },
        );
      },
      onSettled() {
        queryClient.invalidateQueries(trpc.admin.listAlertChats.pathFilter()).catch(console.error);
      },
    }),
  );

  const hasUnread = selectedChat ? selectedChat.unreadCount > 0 : false;

  useEffect(() => {
    if (canHandle && selectedChatId && hasUnread) {
      markChatAsRead({ chatId: selectedChatId });
    }
  }, [canHandle, selectedChatId, hasUnread, markChatAsRead]);

  const sendMessageMutation = useMutation(
    trpc.admin.postAdminMessage.mutationOptions({
      // An answer to an alert that waits for the network would look sent while nobody gets it, so
      // without a connection it fails at once and the text goes back into the field.
      networkMode: 'always',
      async onMutate({ chatId, content, type, image, uuid }) {
        await queryClient.cancelQueries(trpc.admin.getChatMessages.queryFilter({ chatId }));

        const previousMessages = queryClient.getQueryData(
          trpc.admin.getChatMessages.queryKey({ chatId }),
        );
        const currentUserId = previousMessages?.currentUserId ?? 'current-admin-user';

        const optimisticMessage = {
          id: uuid ?? generateMessageId(),
          createdAt: new Date(),
          messagePayload:
            type === MessageType.IMAGE_MSG ? { url: content, ...image } : { text: content },
          senderId: currentUserId,
          senderName: locale === 'de' ? 'Du (Admin)' : 'You (Admin)',
          type: type ?? MessageType.TEXT_MSG,
          status: MessageEventType.CREATED,
          isAdminMessage: true,
        };

        queryClient.setQueryData(trpc.admin.getChatMessages.queryKey({ chatId }), (old) => {
          if (!old) {
            return {
              messages: [optimisticMessage],
              currentUserId,
            };
          }
          return {
            ...old,
            // a resent message may be listed already, when only its response got lost
            messages: [
              ...old.messages.filter((message) => message.id !== optimisticMessage.id),
              optimisticMessage,
            ],
          };
        });

        return { previousMessages, optimisticMessageId: optimisticMessage.id };
      },
      onError: (_error, { chatId }, context) => {
        if (context?.previousMessages) {
          queryClient.setQueryData(
            trpc.admin.getChatMessages.queryKey({ chatId }),
            context.previousMessages,
          );
        }
        // It may be stored although its response got lost, or the alert was closed meanwhile.
        void queryClient.invalidateQueries(trpc.admin.getChatMessages.queryFilter({ chatId }));
        void queryClient.invalidateQueries(trpc.admin.listAlertChats.pathFilter());
      },
      onSuccess: (createdMessage, { chatId, content, type, image }, context) => {
        queryClient.setQueryData(trpc.admin.getChatMessages.queryKey({ chatId }), (old) => {
          if (!old) return old;

          const storedMessage = {
            id: createdMessage.uuid,
            createdAt: createdMessage.createdAt,
            messagePayload:
              type === MessageType.IMAGE_MSG ? { url: content, ...image } : { text: content },
            senderId: createdMessage.senderId ?? 'current-admin-user',
            senderName: locale === 'de' ? 'Du (Admin)' : 'You (Admin)',
            type: type ?? MessageType.TEXT_MSG,
            status: MessageEventType.STORED,
            isAdminMessage: true,
          };

          // The panel now sends the message id along, so the optimistic entry already carries
          // the stored id. Matching and de-duplicating in one pass keeps a plain "is the
          // stored id present?" check from mistaking that entry for an already merged copy
          // and dropping the admin's own message.
          return {
            ...old,
            messages: mergeStoredMessage(
              old.messages,
              storedMessage,
              (context as { optimisticMessageId?: string } | undefined)?.optimisticMessageId,
            ),
          };
        });
        void queryClient.invalidateQueries(trpc.admin.listAlertChats.pathFilter());
      },
    }),
  );

  const closeChatMutation = useMutation(
    trpc.admin.closeChat.mutationOptions({
      onSuccess: () => {
        void queryClient.invalidateQueries(trpc.admin.listAlertChats.pathFilter());
        if (selectedChatId) {
          void queryClient.invalidateQueries(
            trpc.admin.getChatMessages.queryFilter({ chatId: selectedChatId }),
          );
        }
      },
    }),
  );

  const selectedChatIdReference = useRef(selectedChatId);
  useEffect(() => {
    selectedChatIdReference.current = selectedChatId;
  }, [selectedChatId]);

  const currentUserIdReference = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (messagesData?.currentUserId !== undefined) {
      currentUserIdReference.current = messagesData.currentUserId;
    }
  }, [messagesData?.currentUserId]);

  // Audio can only start after a user gesture; unlock the AudioContext on the
  // first interaction so alert/message tones can play later.
  useEffect(() => unlockNotificationSounds(), []);

  // Timestamp of the last message sent from THIS admin panel session. Used to
  // tell the admin's own sends (no tone) apart from messages the same user
  // account sent elsewhere, e.g. from the app on another device (tone).
  const recentLocalMessageIdsReference = useRef<Set<string>>(new Set());

  // The last message of each chat that came back as failed. Its text returns to the field, and
  // sent again it keeps its id, so the server recognises one it stored already.
  const failedSendsReference = useRef(new Map<string, { content: string; messageId: string }>());

  const handleRealtimeMessage = useCallback(
    (event: MessageEvent): void => {
      try {
        if (typeof event.data !== 'string') return;
        const data = superjson.parse<{ json: ChatRealtimeEvent }>(event.data);
        const chatEvent = 'json' in data ? data.json : (data as unknown as ChatRealtimeEvent);

        // typing arrives every few seconds per typist and changes nothing the panel lists
        if (chatEvent.type === 'typing') return;

        // Invalidate chats to instantly update new/unread list in the sidebar
        void queryClient.invalidateQueries(trpc.admin.listAlertChats.pathFilter());

        // If the event is for the active chat and it's a new or updated message, refresh messages.
        // We explicitly ignore 'chat_read_by_admin' events to prevent an infinite feedback loop,
        // as fetching admin messages automatically updates the admin read timestamp and publishes
        // a 'chat_read_by_admin' event.
        const currentSelectedChatId = selectedChatIdReference.current;
        if (
          currentSelectedChatId &&
          chatEvent.chatId === currentSelectedChatId &&
          chatEvent.type !== 'chat_read_by_admin'
        ) {
          void queryClient.invalidateQueries(
            trpc.admin.getChatMessages.queryFilter({ chatId: currentSelectedChatId }),
          );
        }

        // Audible feedback: a new emergency alert rings loudly in the emergency
        // management view; a new message in the currently open chat plays a soft
        // tone (its push notification is suppressed because this chat is open).
        const isOwnRecentPanelSend =
          chatEvent.message?.id && recentLocalMessageIdsReference.current.has(chatEvent.message.id);
        if (isEmergencyAlertCreationEvent(chatEvent)) {
          playAlertRingTone();
        } else if (
          chatEvent.type === 'new_message' &&
          chatEvent.chatId === currentSelectedChatId &&
          !isOwnRecentPanelSend &&
          chatEvent.senderId !== SYSTEM_SENDER_ID &&
          document.visibilityState === 'visible'
        ) {
          playMessageTone();
        }
      } catch (error) {
        console.error('[Admin SSE] Failed to parse real-time event:', error);
      }
    },
    [queryClient, trpc],
  );

  // Whatever was published while the stream was down is not replayed, so a
  // reconnect has to be followed by a refetch or the panel silently stays stale.
  const handleRealtimeResync = useCallback((): void => {
    void queryClient.invalidateQueries(trpc.admin.listAlertChats.pathFilter());
    const currentSelectedChatId = selectedChatIdReference.current;
    if (currentSelectedChatId !== undefined && currentSelectedChatId !== null) {
      void queryClient.invalidateQueries(
        trpc.admin.getChatMessages.queryFilter({ chatId: currentSelectedChatId }),
      );
    }
  }, [queryClient, trpc]);

  const {
    status: realtimeStatus,
    lastSignalAt,
    reconnect: reconnectRealtime,
  } = useAdminRealtimeConnection({
    url: '/api/chat/sse?chatIds=all',
    onEvent: handleRealtimeMessage,
    onResync: handleRealtimeResync,
  });

  const reopenChatMutation = useMutation(
    trpc.admin.reopenChat.mutationOptions({
      onSuccess: () => {
        void queryClient.invalidateQueries(trpc.admin.listAlertChats.pathFilter());
        if (selectedChatId) {
          void queryClient.invalidateQueries(
            trpc.admin.getChatMessages.queryFilter({ chatId: selectedChatId }),
          );
        }
      },
    }),
  );

  return {
    chats,
    closedChats,
    selectedChat,
    messages: messagesData?.messages ?? [], // Ensure type compatibility if needed
    currentUserId: messagesData?.currentUserId,
    loadingChats: loadingChats || loadingClosedChats,
    loadingMessages,
    sending: sendMessageMutation.isPending,
    isClosing: closeChatMutation.isPending,
    isReopening: reopenChatMutation.isPending,
    realtimeStatus,
    lastSignalAt,
    reconnectRealtime: (): void => {
      reconnectRealtime();
      handleRealtimeResync();
    },
    fetchChats: async (): Promise<void> => {
      await Promise.all([refetchChats(), ...(showClosed ? [refetchClosedChats()] : [])]);
    },
    sendMessage: async (
      content: string,
      type?: MessageType,
      image?: ChatImageDetails,
    ): Promise<void> => {
      if (!selectedChatId) return;
      const failedSend = failedSendsReference.current.get(selectedChatId);
      const messageId =
        failedSend?.content === content ? failedSend.messageId : generateMessageId();
      failedSendsReference.current.delete(selectedChatId);
      if (recentLocalMessageIdsReference.current.size > 100) {
        recentLocalMessageIdsReference.current.clear();
      }
      recentLocalMessageIdsReference.current.add(messageId);
      try {
        await sendMessageMutation.mutateAsync({
          chatId: selectedChatId,
          content,
          type: type === MessageType.IMAGE_MSG ? type : MessageType.TEXT_MSG,
          image,
          uuid: messageId,
        });
      } catch (error) {
        failedSendsReference.current.set(selectedChatId, { content, messageId });
        throw error;
      }
    },
    closeChat: async (): Promise<void> => {
      if (!selectedChatId) return;
      await closeChatMutation.mutateAsync({ chatId: selectedChatId });
    },
    reopenChat: async (): Promise<void> => {
      if (!selectedChatId) return;
      await reopenChatMutation.mutateAsync({ chatId: selectedChatId });
    },
  };
};
