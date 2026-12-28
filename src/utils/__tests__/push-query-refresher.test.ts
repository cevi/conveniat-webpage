import { CHAT_PAGE_SIZE } from '@/lib/chat-shared';
import { createTestTrpc } from '@/trpc/test-trpc';
import { refreshChatOfPush } from '@/utils/push-query-refresher';

/**
 * As much of a cached chat as the refresher reads: its id and the message the preview ends
 * in. The refresher reads the lists structurally, so the fixture carries no more.
 */
const chatWithLastMessage = (
  lastMessageId: string,
): { id: string; lastMessage?: { id: string } } => ({
  id: 'chat-cevi-uster',
  lastMessage: { id: lastMessageId },
});

describe('refreshChatOfPush', () => {
  it('makes the chat ask again for its messages and adds none of its own', () => {
    const queries = createTestTrpc();
    const { trpc, queryClient } = queries;
    // the key `useMessageInfiniteScroll` reads
    const screenKey = trpc.chat.infiniteMessages.infiniteQueryKey({
      chatId: 'chat-cevi-uster',
      limit: CHAT_PAGE_SIZE,
      parentId: undefined,
    });
    const messages = {
      pages: [{ items: [{ id: 'message-1' }], nextCursor: undefined }],
      pageParams: [undefined],
    };
    queryClient.setQueryData(screenKey, messages as never);

    refreshChatOfPush(queries, 'chat-cevi-uster');

    expect(queryClient.getQueryState(screenKey)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryData(screenKey)).toEqual(messages);
  });

  it('invalidates nothing when the stream already cached the pushed message', () => {
    const queries = createTestTrpc();
    const { trpc, queryClient } = queries;
    const screenKey = trpc.chat.infiniteMessages.infiniteQueryKey({
      chatId: 'chat-cevi-uster',
      limit: CHAT_PAGE_SIZE,
      parentId: undefined,
    });
    queryClient.setQueryData(screenKey, {
      pages: [{ items: [{ id: 'message-1' }], nextCursor: undefined }],
      pageParams: [undefined],
    } as never);
    queryClient.setQueryData(trpc.chat.chats.queryKey({}), [
      chatWithLastMessage('message-0'),
    ] as never);

    refreshChatOfPush(queries, 'chat-cevi-uster', 'message-1');

    expect(queryClient.getQueryState(screenKey)?.isInvalidated).not.toBe(true);
    expect(queryClient.getQueryState(trpc.chat.chats.queryKey({}))?.isInvalidated).not.toBe(true);
  });

  it('refetches the chat when the pushed message is not cached, the stream being down', () => {
    const queries = createTestTrpc();
    const { trpc, queryClient } = queries;
    const screenKey = trpc.chat.infiniteMessages.infiniteQueryKey({
      chatId: 'chat-cevi-uster',
      limit: CHAT_PAGE_SIZE,
      parentId: undefined,
    });
    queryClient.setQueryData(screenKey, {
      pages: [{ items: [{ id: 'message-0' }], nextCursor: undefined }],
      pageParams: [undefined],
    } as never);

    refreshChatOfPush(queries, 'chat-cevi-uster', 'message-1');

    expect(queryClient.getQueryState(screenKey)?.isInvalidated).toBe(true);
  });

  it('finds a thread reply cached under its parent page', () => {
    const queries = createTestTrpc();
    const { trpc, queryClient } = queries;
    const threadKey = trpc.chat.infiniteMessages.infiniteQueryKey({
      chatId: 'chat-cevi-uster',
      limit: CHAT_PAGE_SIZE,
      parentId: 'message-0',
    });
    queryClient.setQueryData(threadKey, {
      pages: [{ items: [{ id: 'message-1' }], nextCursor: undefined }],
      pageParams: [undefined],
    } as never);

    refreshChatOfPush(queries, 'chat-cevi-uster', 'message-1');

    expect(queryClient.getQueryState(threadKey)?.isInvalidated).not.toBe(true);
  });

  it('leaves the chat lists alone when their preview already is the pushed message', () => {
    const queries = createTestTrpc();
    const { trpc, queryClient } = queries;
    queryClient.setQueryData(trpc.chat.chats.queryKey({}), [
      chatWithLastMessage('message-1'),
    ] as never);

    refreshChatOfPush(queries, 'chat-cevi-uster', 'message-1');

    expect(queryClient.getQueryState(trpc.chat.chats.queryKey({}))?.isInvalidated).not.toBe(true);
  });

  it('refetches the chat lists when their preview ends before the pushed message', () => {
    const queries = createTestTrpc();
    const { trpc, queryClient } = queries;
    queryClient.setQueryData(trpc.chat.chats.queryKey({}), [
      chatWithLastMessage('message-0'),
    ] as never);

    refreshChatOfPush(queries, 'chat-cevi-uster', 'message-1');

    expect(queryClient.getQueryState(trpc.chat.chats.queryKey({}))?.isInvalidated).toBe(true);
  });
});
