/**
 * @jest-environment jsdom
 */

import { useChatDetail, useChats } from '@/features/chat/hooks/use-chats';
import type { ChatWithMessagePreview } from '@/features/chat/types/api-dto-types';
import { CHAT_PAGE_SIZE } from '@/lib/chat-shared';
import { createTestTrpc } from '@/trpc/test-trpc';
import { act, renderHook, waitFor } from '@testing-library/react';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);

const CHAT_ID = 'chat-cevi-uster';

/** The service worker the page listens on; the tests dispatch push broadcasts on it. */
const fakeServiceWorker = new EventTarget();

/** What the worker posts for a Web Push: `{ type: 'notification', data: <push payload> }`. */
const broadcastFor = (chatId: string, messageId?: string): MessageEvent =>
  new MessageEvent('message', {
    data: {
      type: 'notification',
      data: {
        title: 'Cevi Uster',
        body: 'Anna Muster: hallo zäme',
        data: {
          url: `/app/chat/${chatId}`,
          ...(messageId === undefined ? {} : { messageId }),
        },
      },
    },
  });

/** A chat in the cached list, ending in the message with this id. */
const chatInList = (lastMessageId: string): ChatWithMessagePreview => ({
  id: CHAT_ID,
  name: 'Cevi Uster',
  status: 'OPEN',
  chatType: 'GROUP',
  lastMessage: {
    id: lastMessageId,
    senderId: 'user-anna',
    messagePreview: 'Hallo zäme',
    createdAt: new Date(),
    status: 'STORED',
  },
  lastUpdate: new Date(),
  unreadCount: 1,
  messageCount: 10,
  userChatPermission: 'MEMBER',
});

const cachedMessages = (
  ...ids: string[]
): {
  pages: { items: { id: string }[]; nextCursor?: undefined }[];
  pageParams: undefined[];
} => ({
  pages: [{ items: ids.map((id) => ({ id })), nextCursor: undefined }],
  pageParams: [undefined],
});

describe('use-chats on a forwarded push', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis.navigator, 'serviceWorker', {
      configurable: true,
      value: fakeServiceWorker,
    });
  });

  it('lets a message the stream already cached pass without refetching the list', () => {
    const queries = createTestTrpc({ 'chat.chats': () => [chatInList('message-0')] });
    const { trpc, queryClient } = queries;
    queryClient.setQueryData(
      trpc.chat.infiniteMessages.infiniteQueryKey({
        chatId: CHAT_ID,
        limit: CHAT_PAGE_SIZE,
        parentId: undefined,
      }),
      cachedMessages('message-1') as never,
    );
    const chatsKey = trpc.chat.chats.queryKey({});

    const list = renderHook(() => useChats(), { wrapper: queries.wrapper });

    act(() => {
      fakeServiceWorker.dispatchEvent(broadcastFor(CHAT_ID, 'message-1'));
    });

    expect(queryClient.getQueryState(chatsKey)?.isInvalidated).not.toBe(true);
    list.unmount();
  });

  it('refetches the list when the stream did not deliver the message', () => {
    const queries = createTestTrpc({ 'chat.chats': () => [chatInList('message-0')] });
    const { trpc, queryClient } = queries;
    const chatsKey = trpc.chat.chats.queryKey({});

    const list = renderHook(() => useChats(), { wrapper: queries.wrapper });

    act(() => {
      fakeServiceWorker.dispatchEvent(broadcastFor(CHAT_ID, 'message-1'));
    });

    expect(queryClient.getQueryState(chatsKey)?.isInvalidated).toBe(true);
    list.unmount();
  });

  it('leaves the list alone when its preview already is the pushed message', async () => {
    const queries = createTestTrpc({ 'chat.chats': () => [chatInList('message-1')] });
    const { trpc, queryClient } = queries;
    const chatsKey = trpc.chat.chats.queryKey({});

    const list = renderHook(() => useChats(), { wrapper: queries.wrapper });
    // The gate compares against the loaded list, which arrives after the first fetch.
    await waitFor(() => expect(queryClient.getQueryData(chatsKey)).toBeDefined());

    act(() => {
      fakeServiceWorker.dispatchEvent(broadcastFor(CHAT_ID, 'message-1'));
    });

    expect(queryClient.getQueryState(chatsKey)?.isInvalidated).not.toBe(true);
    list.unmount();
  });

  it('shows an open chat the pushed message without refetching it', () => {
    const queries = createTestTrpc({ 'chat.chatDetails': () => ({ id: CHAT_ID }) });
    const { trpc, queryClient } = queries;
    const detailsKey = trpc.chat.chatDetails.queryKey({ chatId: CHAT_ID });
    const messagesKey = trpc.chat.infiniteMessages.infiniteQueryKey({
      chatId: CHAT_ID,
      limit: CHAT_PAGE_SIZE,
      parentId: undefined,
    });
    queryClient.setQueryData(messagesKey, cachedMessages('message-1') as never);

    const detail = renderHook(() => useChatDetail(CHAT_ID), { wrapper: queries.wrapper });

    act(() => {
      fakeServiceWorker.dispatchEvent(broadcastFor(CHAT_ID, 'message-1'));
    });

    expect(queryClient.getQueryState(detailsKey)?.isInvalidated).not.toBe(true);
    expect(queryClient.getQueryState(messagesKey)?.isInvalidated).not.toBe(true);
    detail.unmount();
  });

  it('refetches an open chat when the pushed message is missing', () => {
    const queries = createTestTrpc({ 'chat.chatDetails': () => ({ id: CHAT_ID }) });
    const { trpc, queryClient } = queries;
    const detailsKey = trpc.chat.chatDetails.queryKey({ chatId: CHAT_ID });
    const messagesKey = trpc.chat.infiniteMessages.infiniteQueryKey({
      chatId: CHAT_ID,
      limit: CHAT_PAGE_SIZE,
      parentId: undefined,
    });
    queryClient.setQueryData(messagesKey, cachedMessages('message-0') as never);

    const detail = renderHook(() => useChatDetail(CHAT_ID), { wrapper: queries.wrapper });

    act(() => {
      fakeServiceWorker.dispatchEvent(broadcastFor(CHAT_ID, 'message-1'));
    });

    expect(queryClient.getQueryState(detailsKey)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(messagesKey)?.isInvalidated).toBe(true);
    detail.unmount();
  });
});
