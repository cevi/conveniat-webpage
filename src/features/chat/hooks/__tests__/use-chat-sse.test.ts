/**
 * @jest-environment jsdom
 */

import { CHAT_PAGE_SIZE } from '@/features/chat/constants';
import { useChatSSE } from '@/features/chat/hooks/use-chat-sse';
import { notifyRealtimeChatMessage } from '@/features/chat/utils/realtime-message-notification';
import type { TestTrpc } from '@/trpc/test-trpc';
import { createTestTrpc } from '@/trpc/test-trpc';
import type { QueryKey } from '@tanstack/react-query';
import { hashKey, useQuery } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';

jest.mock('superjson', () => ({
  parse: (data: unknown): unknown => JSON.parse(data as string),
  stringify: (data: unknown): string => JSON.stringify(data),
}));

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);

jest.mock('@/features/chat/utils/realtime-message-notification', () => ({
  notifyRealtimeChatMessage: jest.fn(),
}));

/** A chat list row with the two counters the resync compares, as the cache holds it. */
const chatRow = (id: string, lastMessageSeq: number, contentChangeSeq: number): never =>
  ({ id, lastMessageSeq, contentChangeSeq }) as never;

/** A reply of Anna in the thread of `message-1`, as the stream and the catch-up bring it. */
const reply = (id: string): object => ({
  id,
  parentId: 'message-1',
  messagePayload: { text: 'Bin dabei' },
  senderId: 'anna',
  senderName: 'Anna',
  createdAt: '2027-07-25T12:00:00.000Z',
  status: 'STORED',
  type: 'TEXT_MSG',
});

/** A cached message, as far as its thread is counted. */
interface Counted {
  replyCount?: number;
}

describe('useChatSSE', () => {
  let mockEventSourceConstructor: jest.Mock;
  const mockAddEventListener = jest.fn();
  const mockClose = jest.fn();
  let testTrpc: TestTrpc;

  const renderSSE = (chatIds: string[]): { unmount: () => void } =>
    renderHook(() => useChatSSE(chatIds), { wrapper: testTrpc.wrapper });

  /** the listener the open stream registered for `type` */
  const streamListener = (type: string): ((event: unknown) => void) | undefined =>
    (mockAddEventListener.mock.calls as [string, (event: unknown) => void][]).findLast(
      ([eventType]) => eventType === type,
    )?.[1];

  /** counts how often each cached query is invalidated from here on */
  const countInvalidations = (): ((queryKey: QueryKey) => number) => {
    const counts = new Map<string, number>();
    testTrpc.queryClient.getQueryCache().subscribe((event) => {
      if (event.type === 'updated' && event.action.type === 'invalidate') {
        counts.set(event.query.queryHash, (counts.get(event.query.queryHash) ?? 0) + 1);
      }
    });
    return (queryKey) => counts.get(hashKey(queryKey)) ?? 0;
  };

  const rootMessagesKey = (id: string): QueryKey =>
    testTrpc.trpc.chat.infiniteMessages.infiniteQueryKey({
      chatId: id,
      limit: CHAT_PAGE_SIZE,
      parentId: undefined,
    });

  /** Fires the gap's `resync` frame and lets its jittered catch-up run. */
  const triggerResync = (): void => {
    streamListener('resync')?.({});
    // the catch-up is spread over a jitter window of up to 30 s
    jest.advanceTimersByTime(30_000);
  };

  /** Signs the hook in and seeds the caches a resync compares against. */
  const setup = (chatId: string): ((queryKey: QueryKey) => number) => {
    const { trpc, queryClient } = testTrpc;
    queryClient.setQueryData(trpc.chat.user.queryKey({}), 'user-uuid-123');
    queryClient.setQueryData(rootMessagesKey(chatId), {
      pageParams: [null],
      pages: [{ items: [{ id: 'message-1', messagePayload: { text: 'Hoi' } }] }],
    });
    return countInvalidations();
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockEventSourceConstructor = jest.fn().mockImplementation((url: string) => ({
      url,
      addEventListener: mockAddEventListener,
      removeEventListener: jest.fn(),
      close: mockClose,
    }));
    globalThis.EventSource = mockEventSourceConstructor as unknown as typeof EventSource;

    testTrpc = createTestTrpc();
    // signed in: `chat.user` never goes stale, so the seeded answer is all the hook reads
    testTrpc.queryClient.setQueryData(testTrpc.trpc.chat.user.queryKey({}), 'user-uuid-123');
  });

  afterEach(() => {
    // Flushes the coalescing timeout that tears the shared stream down, so the next
    // test starts without a subscription. `runAllTimers` cannot be used: the shared
    // engine keeps a heartbeat watchdog interval running while a stream is open.
    jest.advanceTimersByTime(1);
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('constructs correct EventSource URL with user channel and non-empty chat IDs', () => {
    const chatId = '550e8400-e29b-41d4-a716-446655440000';
    const { unmount } = renderSSE([chatId, '', '   ']);

    jest.advanceTimersByTime(1);

    expect(mockEventSourceConstructor).toHaveBeenCalledTimes(1);
    const calls = mockEventSourceConstructor.mock.calls as string[][];
    const calledUrl = calls[0]?.[0] ?? '';
    expect(calledUrl).toContain('/api/chat/sse?chatIds=');
    expect(calledUrl).toContain(chatId);
    expect(calledUrl).toContain('user-uuid-123');
    expect(calledUrl).not.toContain('chatIds=,');
    expect(calledUrl).not.toMatch(/chatIds=(,|$)/);

    unmount();
    jest.advanceTimersByTime(1);
  });

  it('connects to user channel when chatIds is empty array', () => {
    const { unmount } = renderSSE([]);

    jest.advanceTimersByTime(1);

    expect(mockEventSourceConstructor).toHaveBeenCalledTimes(1);
    const calls = mockEventSourceConstructor.mock.calls as string[][];
    const calledUrl = calls[0]?.[0] ?? '';
    // The reason depends on whether an earlier test already opened the shared stream.
    expect(calledUrl).toMatch(/^\/api\/chat\/sse\?chatIds=user-uuid-123&reason=\w+$/);

    unmount();
    jest.advanceTimersByTime(1);
  });

  it('does not open EventSource if currentUser is empty or undefined', () => {
    // signed out, or `chat.user` has not answered yet
    testTrpc = createTestTrpc({ 'chat.user': () => new Promise(() => {}) });

    const { unmount } = renderSSE(['550e8400-e29b-41d4-a716-446655440000']);

    jest.advanceTimersByTime(1);

    expect(mockEventSourceConstructor).not.toHaveBeenCalled();

    unmount();
    jest.advanceTimersByTime(1);
  });

  it.each([
    ['refetches the details of an archived chat once it is reopened', new Date(0), 1],
    ['only patches the details of a chat that was never archived', null, 0],
  ])('%s', (_, archivedAt, refetches) => {
    const chatId = '550e8400-e29b-41d4-a716-446655440000';
    const { trpc, queryClient } = testTrpc;
    const detailsKey = trpc.chat.chatDetails.queryKey({ chatId });
    queryClient.setQueryData(detailsKey, { archivedAt, status: 'CLOSED' } as never);
    const { unmount } = renderSSE([chatId]);
    jest.advanceTimersByTime(1);
    const invalidations = countInvalidations();

    streamListener('message')?.({
      data: JSON.stringify({
        type: 'chat_updated',
        chatId,
        senderId: 'system',
        chat: { status: 'OPEN', capabilities: [] },
      }),
    });

    expect(queryClient.getQueryData(detailsKey)?.status).toBe('OPEN');
    expect(invalidations(detailsKey)).toBe(refetches);

    unmount();
    jest.advanceTimersByTime(1);
  });

  it.each([
    ['closes', '2027-07-24T09:00:00.000Z', true],
    ['reopens', null, false],
  ])('%s a chat for everyone, also where the user hid it', (_, archivedAt, isArchived) => {
    const chatId = '550e8400-e29b-41d4-a716-446655440000';
    const { trpc, queryClient } = testTrpc;
    const hiddenKey = trpc.chat.hiddenChats.queryKey({});
    const detailsKey = trpc.chat.chatDetails.queryKey({ chatId });
    queryClient.setQueryData(hiddenKey, [
      { id: chatId, isArchived: !isArchived, isMuted: true },
    ] as never);
    queryClient.setQueryData(detailsKey, {
      archivedAt: isArchived ? null : new Date(0),
      status: 'OPEN',
    } as never);
    const { unmount } = renderSSE([chatId]);
    jest.advanceTimersByTime(1);

    streamListener('message')?.({
      data: JSON.stringify({
        type: 'chat_updated',
        chatId,
        senderId: 'system',
        chat: { status: 'OPEN', capabilities: [], archivedAt },
      }),
    });

    expect(queryClient.getQueryData(hiddenKey)).toEqual([
      { id: chatId, isArchived, isMuted: true, status: 'OPEN' },
    ]);
    expect(queryClient.getQueryData(detailsKey)?.archivedAt).toEqual(
      archivedAt === null ? null : new Date(archivedAt),
    );

    unmount();
    jest.advanceTimersByTime(1);
  });

  it('refetches both lists and the details when a hidden chat comes back', () => {
    const chatId = '550e8400-e29b-41d4-a716-446655440000';
    const { trpc, queryClient } = testTrpc;
    const chatsKey = trpc.chat.chats.queryKey({});
    const hiddenKey = trpc.chat.hiddenChats.queryKey({});
    const detailsKey = trpc.chat.chatDetails.queryKey({ chatId });
    queryClient.setQueryData(chatsKey, []);
    queryClient.setQueryData(hiddenKey, [{ id: chatId }] as never);
    queryClient.setQueryData(detailsKey, { isHidden: true } as never);
    const { unmount } = renderSSE([]);
    jest.advanceTimersByTime(1);
    const invalidations = countInvalidations();

    // it comes on the user's own channel, as nobody listens for a hidden chat
    streamListener('message')?.({
      data: JSON.stringify({
        type: 'new_chat',
        chatId,
        channel: 'user-uuid-123',
        senderId: 'someone-else',
      }),
    });

    expect([chatsKey, hiddenKey, detailsKey].map((key) => invalidations(key))).toEqual([1, 1, 1]);

    unmount();
    jest.advanceTimersByTime(1);
  });

  it('drops a chat the user is no longer in from both lists', () => {
    const chatId = '550e8400-e29b-41d4-a716-446655440000';
    const { trpc, queryClient } = testTrpc;
    const chatsKey = trpc.chat.chats.queryKey({});
    const hiddenKey = trpc.chat.hiddenChats.queryKey({});
    queryClient.setQueryData(chatsKey, [{ id: 'other' }] as never);
    queryClient.setQueryData(hiddenKey, [{ id: chatId }] as never);
    const { unmount } = renderSSE([]);
    jest.advanceTimersByTime(1);

    streamListener('message')?.({
      data: JSON.stringify({
        type: 'membership_revoked',
        chatId,
        channel: 'user-uuid-123',
        senderId: 'system',
      }),
    });

    expect(queryClient.getQueryData(chatsKey)).toEqual([{ id: 'other' }]);
    expect(queryClient.getQueryData(hiddenKey)).toEqual([]);

    unmount();
    jest.advanceTimersByTime(1);
  });

  it('patches the chat list for a new message instead of refetching it', () => {
    const chatId = '550e8400-e29b-41d4-a716-446655440000';
    const otherChatId = '550e8400-e29b-41d4-a716-446655440001';
    const { trpc, queryClient } = testTrpc;
    const chatsKey = trpc.chat.chats.queryKey({});
    queryClient.setQueryData(chatsKey, [
      { id: otherChatId, unreadCount: 0, messageCount: 1 },
      { id: chatId, unreadCount: 0, messageCount: 1 },
    ] as never);
    const { unmount } = renderSSE([chatId]);
    jest.advanceTimersByTime(1);

    const onMessage = streamListener('message');
    onMessage?.({
      data: JSON.stringify({
        type: 'new_message',
        chatId,
        senderId: 'someone-else',
        message: {
          id: 'message-1',
          createdAt: '2027-07-24T09:00:00Z',
          messagePayload: { text: 'Znacht gibt es um sechs' },
          senderId: 'someone-else',
          status: 'STORED',
          type: 'TEXT_MSG',
        },
      }),
    });

    expect(queryClient.getQueryState(chatsKey)?.isInvalidated).toBe(false);
    expect(queryClient.getQueryData(chatsKey)).toEqual([
      expect.objectContaining({ id: chatId, unreadCount: 1 }),
      expect.objectContaining({ id: otherChatId, unreadCount: 0 }),
    ]);

    unmount();
    jest.advanceTimersByTime(1);
  });

  it('shows a message another member deleted as deleted, without refetching it', () => {
    const chatId = '550e8400-e29b-41d4-a716-446655440000';
    const { trpc, queryClient } = testTrpc;
    const chatsKey = trpc.chat.chats.queryKey({});
    queryClient.setQueryData(chatsKey, [
      {
        id: chatId,
        unreadCount: 0,
        lastMessage: { id: 'message-1', senderId: 'someone-else', messagePreview: 'Hoi' },
      },
    ] as never);
    const messagesKey = trpc.chat.infiniteMessages.infiniteQueryKey({
      chatId,
      limit: CHAT_PAGE_SIZE,
      parentId: undefined,
    });
    queryClient.setQueryData(messagesKey, {
      pageParams: [null],
      pages: [
        {
          items: [
            {
              id: 'message-1',
              messagePayload: { text: 'Das Passwort ist 1234' },
              reactions: [{ emoji: '👍', userId: 'user-uuid-123', userName: 'Anna' }],
            },
          ],
        },
      ],
    } as never);
    const { unmount } = renderSSE([chatId]);
    jest.advanceTimersByTime(1);

    const onMessage = streamListener('message');
    onMessage?.({
      data: JSON.stringify({
        type: 'message_deleted',
        chatId,
        senderId: 'someone-else',
        message: {
          id: 'message-1',
          createdAt: '2027-07-24T09:00:00Z',
          messagePayload: {},
          senderId: 'someone-else',
          status: 'STORED',
          type: 'TEXT_MSG',
          deletedAt: '2027-07-24T09:05:00Z',
        },
      }),
    });

    expect(queryClient.getQueryData(messagesKey)?.pages[0]?.items[0]).toMatchObject({
      id: 'message-1',
      messagePayload: {},
      reactions: [],
      deletedAt: new Date('2027-07-24T09:05:00Z'),
    });
    expect(queryClient.getQueryState(messagesKey)?.isInvalidated).toBe(false);
    expect(queryClient.getQueryData(chatsKey)).toEqual([
      expect.objectContaining({
        lastMessage: expect.objectContaining({
          messagePreview: expect.objectContaining({ de: 'Nachricht gelöscht' }) as unknown,
        }) as unknown,
      }),
    ]);

    unmount();
    jest.advanceTimersByTime(1);
  });

  it('shows the edit in an open thread or quote, and refetches no other message', async () => {
    const chatId = '550e8400-e29b-41d4-a716-446655440000';
    let editedText = 'Treffpunkt beim Hof Züri 11';
    testTrpc = createTestTrpc({
      'chat.getMessage': (input) => {
        const { messageId } = input as { messageId: string };
        return { id: messageId, messagePayload: { text: editedText } };
      },
    });
    const { trpc, queryClient, calls, wrapper } = testTrpc;
    queryClient.setQueryData(trpc.chat.user.queryKey({}), 'user-uuid-123');
    for (const messageId of ['message-1', 'message-2']) {
      queryClient.setQueryData(trpc.chat.getMessage.queryKey({ messageId }), {
        id: messageId,
        messagePayload: { text: editedText },
      } as never);
    }
    // what a thread header and a quote preview read
    const shown = (messageId: string): { current: unknown } =>
      renderHook(() => useQuery(trpc.chat.getMessage.queryOptions({ messageId })), { wrapper })
        .result;
    const edited = shown('message-1');
    const other = shown('message-2');
    const { unmount } = renderSSE([chatId]);
    jest.advanceTimersByTime(1);

    editedText = 'Treffpunkt beim Hof Cevi Uster';
    streamListener('message')?.({
      data: JSON.stringify({
        type: 'message_updated',
        chatId,
        senderId: 'someone-else',
        message: {
          id: 'message-1',
          createdAt: '2027-07-24T09:00:00Z',
          messagePayload: { text: editedText },
          senderId: 'someone-else',
          status: 'STORED',
          type: 'TEXT_MSG',
        },
      }),
    });

    await waitFor(() =>
      expect(edited.current).toMatchObject({
        data: { messagePayload: { text: 'Treffpunkt beim Hof Cevi Uster' } },
      }),
    );
    expect(other.current).toMatchObject({
      data: { messagePayload: { text: 'Treffpunkt beim Hof Züri 11' } },
    });
    expect(calls.filter(({ path }) => path === 'chat.getMessage')).toEqual([
      { path: 'chat.getMessage', input: { messageId: 'message-1' } },
    ]);

    unmount();
    jest.advanceTimersByTime(1);
  });

  it('shows a reaction without marking the messages for a refetch', () => {
    const chatId = '550e8400-e29b-41d4-a716-446655440000';
    const invalidations = setup(chatId);
    const { unmount } = renderSSE([chatId]);
    jest.advanceTimersByTime(1);
    const reaction = { emoji: '👍', userId: 'anna', userName: 'Anna' };
    const event = {
      type: 'message_updated',
      chatId,
      senderId: 'anna',
      message: { id: 'message-1', messagePayload: {}, status: 'STORED', type: 'TEXT_MSG' },
    };

    streamListener('message')?.({
      data: JSON.stringify({ ...event, reaction: { ...reaction, added: true } }),
    });

    expect(testTrpc.queryClient.getQueryData(rootMessagesKey(chatId))).toMatchObject({
      pages: [{ items: [{ id: 'message-1', reactions: [reaction] }] }],
    });
    expect(invalidations(rootMessagesKey(chatId))).toBe(0);

    // a server from before the reaction was sent
    streamListener('message')?.({ data: JSON.stringify(event) });
    expect(invalidations(rootMessagesKey(chatId))).toBe(1);

    unmount();
    jest.advanceTimersByTime(1);
  });

  describe('the reply count of a thread', () => {
    const chatId = '550e8400-e29b-41d4-a716-446655440000';
    const deliver = (id: string): void =>
      streamListener('message')?.({
        data: JSON.stringify({
          type: 'new_message',
          chatId,
          senderId: 'anna',
          message: reply(id),
        }),
      });

    /** What the chip in the chat, the head of the open thread and the chat's details count. */
    const replyCounts = (): (number | undefined)[] => {
      const { trpc, queryClient } = testTrpc;
      return [
        queryClient.getQueryData<{ pages: { items: Counted[] }[] }>(rootMessagesKey(chatId))
          ?.pages[0]?.items[0]?.replyCount,
        queryClient.getQueryData<Counted>(trpc.chat.getMessage.queryKey({ messageId: 'message-1' }))
          ?.replyCount,
        queryClient.getQueryData<{ messages: Counted[] }>(
          trpc.chat.chatDetails.queryKey({ chatId }),
        )?.messages[0]?.replyCount,
      ];
    };

    /** The chat opened from the list, which stays mounted behind it. */
    const openFromList = (): (() => void) => {
      const { trpc, queryClient } = testTrpc;
      setup(chatId);
      const messageKey = trpc.chat.getMessage.queryKey({ messageId: 'message-1' });
      queryClient.setQueryData(messageKey, { id: 'message-1' } as never);
      queryClient.setQueryData(trpc.chat.chatDetails.queryKey({ chatId }), {
        messages: [{ id: 'message-1' }],
      } as never);
      const list = renderSSE([chatId]);
      const chat = renderSSE([chatId]);
      jest.advanceTimersByTime(1);
      return () => {
        chat.unmount();
        list.unmount();
        jest.advanceTimersByTime(1);
      };
    };

    it('goes up by one per reply, with the list mounted behind the chat', () => {
      const close = openFromList();

      deliver('reply-1');
      expect(replyCounts()).toEqual([1, 1, 1]);
      deliver('reply-2');
      expect(replyCounts()).toEqual([2, 2, 2]);

      close();
    });

    it('counts a reply once that came live and again with the catch-up after a gap', async () => {
      testTrpc = createTestTrpc({
        'chat.chats': () => [chatRow(chatId, 12, 3)],
        'chat.hiddenChats': () => [],
        // the list does not raise its position for a live message, so the first one comes again
        'chat.getMessagesAfter': () => ({
          items: [reply('reply-1'), reply('reply-2')],
          hasMore: false,
        }),
      });
      testTrpc.queryClient.setQueryData(testTrpc.trpc.chat.chats.queryKey({}), [
        { ...(chatRow(chatId, 10, 3) as object), lastMessage: { id: 'reply-1' } },
      ] as never);
      const close = openFromList();
      deliver('reply-1');

      triggerResync();

      const chatsKey = testTrpc.trpc.chat.chats.queryKey({});
      await waitFor(() =>
        expect(testTrpc.queryClient.getQueryData(chatsKey)).toEqual([chatRow(chatId, 12, 3)]),
      );
      await waitFor(() => expect(replyCounts()[0]).toBeGreaterThan(1));
      // both screens catch up, give the second one time to
      await jest.advanceTimersByTimeAsync(100);
      expect(replyCounts()).toEqual([2, 2, 2]);

      close();
    });
  });

  describe('resync after a delivery gap', () => {
    const chatId = '550e8400-e29b-41d4-a716-446655440000';
    const otherChatId = '550e8400-e29b-41d4-a716-446655440001';

    it('refetches the chat whose content changed during the gap', async () => {
      testTrpc = createTestTrpc({
        'chat.chats': () => [chatRow(chatId, 10, 5)],
        'chat.hiddenChats': () => [],
      });
      const { trpc, queryClient } = testTrpc;
      queryClient.setQueryData(trpc.chat.chats.queryKey({}), [chatRow(chatId, 10, 3)] as never);
      const detailsKey = trpc.chat.chatDetails.queryKey({ chatId });
      queryClient.setQueryData(detailsKey, {} as never);
      const flagsKey = trpc.chat.getFeatureFlags.queryKey();
      queryClient.setQueryData(flagsKey, {} as never);
      const messageKey = trpc.chat.getMessage.queryKey({ messageId: 'message-1' });
      queryClient.setQueryData(messageKey, {} as never);
      const invalidations = setup(chatId);
      const { unmount } = renderSSE([chatId]);
      jest.advanceTimersByTime(1);

      triggerResync();

      await waitFor(() => expect(invalidations(rootMessagesKey(chatId))).toBe(1));
      expect(invalidations(detailsKey)).toBe(1);
      // an edit reaches an open thread's parent and a quote preview through `getMessage`
      expect(invalidations(messageKey)).toBe(1);
      expect(invalidations(flagsKey)).toBe(1);
      // the catch-up is for messages, not for a chat whose content changed
      expect(testTrpc.calls.filter(({ path }) => path === 'chat.getMessagesAfter')).toEqual([]);

      unmount();
      jest.advanceTimersByTime(1);
    });

    it('appends the messages a chat gained during the gap, silently', async () => {
      testTrpc = createTestTrpc({
        'chat.chats': () => [chatRow(chatId, 12, 3)],
        'chat.hiddenChats': () => [],
        'chat.getMessagesAfter': () => ({
          items: [
            {
              id: 'message-11',
              messagePayload: { text: 'Noch einer' },
              senderId: 'someone-else',
              status: 'STORED',
              type: 'TEXT_MSG',
            },
            {
              id: 'message-12',
              messagePayload: { text: 'Und noch einer' },
              senderId: 'someone-else',
              status: 'STORED',
              type: 'TEXT_MSG',
            },
          ],
          hasMore: false,
        }),
      });
      const { trpc, queryClient } = testTrpc;
      const chatsKey = trpc.chat.chats.queryKey({});
      queryClient.setQueryData(chatsKey, [chatRow(chatId, 10, 3)] as never);
      const invalidations = setup(chatId);
      const { unmount } = renderSSE([chatId]);
      jest.advanceTimersByTime(1);

      triggerResync();

      // newest first, the way the page holds them; nothing invalidated, nothing announced
      await waitFor(() => {
        const page = queryClient.getQueryData<{ pages: { items: { id: string }[] }[] }>(
          rootMessagesKey(chatId),
        );
        expect(page?.pages[0]?.items.map((item) => item.id)).toEqual([
          'message-12',
          'message-11',
          'message-1',
        ]);
      });
      expect(invalidations(rootMessagesKey(chatId))).toBe(0);
      expect(notifyRealtimeChatMessage).not.toHaveBeenCalled();
      expect(testTrpc.calls.filter(({ path }) => path === 'chat.getMessagesAfter')).toEqual([
        { path: 'chat.getMessagesAfter', input: { chatId, afterSeq: 10 } },
      ]);
      // the refetched list holds the new counters, so the next gap compares against them
      expect(queryClient.getQueryData(chatsKey)).toEqual([chatRow(chatId, 12, 3)]);

      unmount();
      jest.advanceTimersByTime(1);
    });

    it('leaves the caches of a chat the gap missed nothing in', async () => {
      testTrpc = createTestTrpc({
        'chat.chats': () => [chatRow(chatId, 10, 3)],
        'chat.hiddenChats': () => [],
      });
      const { trpc, queryClient } = testTrpc;
      queryClient.setQueryData(trpc.chat.chats.queryKey({}), [chatRow(chatId, 10, 3)] as never);
      const detailsKey = trpc.chat.chatDetails.queryKey({ chatId });
      queryClient.setQueryData(detailsKey, {} as never);
      const flagsKey = trpc.chat.getFeatureFlags.queryKey();
      queryClient.setQueryData(flagsKey, {} as never);
      const messageKey = trpc.chat.getMessage.queryKey({ messageId: 'message-1' });
      queryClient.setQueryData(messageKey, {} as never);
      const invalidations = setup(chatId);
      const { unmount } = renderSSE([chatId]);
      jest.advanceTimersByTime(1);

      triggerResync();

      // the flags are the one thing every resync asks for again
      await waitFor(() => expect(invalidations(flagsKey)).toBe(1));
      expect(invalidations(rootMessagesKey(chatId))).toBe(0);
      expect(invalidations(detailsKey)).toBe(0);
      expect(invalidations(messageKey)).toBe(0);
      expect(testTrpc.calls.filter(({ path }) => path === 'chat.getMessagesAfter')).toEqual([]);

      unmount();
      jest.advanceTimersByTime(1);
    });

    it('refetches a chat that left the lists during the gap', async () => {
      testTrpc = createTestTrpc({
        'chat.chats': () => [],
        'chat.hiddenChats': () => [],
      });
      const { trpc, queryClient } = testTrpc;
      queryClient.setQueryData(trpc.chat.chats.queryKey({}), [chatRow(chatId, 10, 3)] as never);
      const invalidations = setup(chatId);
      const { unmount } = renderSSE([chatId]);
      jest.advanceTimersByTime(1);

      triggerResync();

      // hidden, archived or left: the lists answer for it, the chat asks again
      await waitFor(() => expect(invalidations(rootMessagesKey(chatId))).toBe(1));

      unmount();
      jest.advanceTimersByTime(1);
    });

    it('refetches a chat whose gap grew past what a catch-up hands over', async () => {
      testTrpc = createTestTrpc({
        'chat.chats': () => [chatRow(chatId, 500, 3)],
        'chat.hiddenChats': () => [],
        'chat.getMessagesAfter': () => ({ items: [], hasMore: true }),
      });
      const { trpc, queryClient } = testTrpc;
      queryClient.setQueryData(trpc.chat.chats.queryKey({}), [chatRow(chatId, 10, 3)] as never);
      const invalidations = setup(chatId);
      const { unmount } = renderSSE([chatId]);
      jest.advanceTimersByTime(1);

      triggerResync();

      await waitFor(() => expect(invalidations(rootMessagesKey(chatId))).toBe(1));
      expect(testTrpc.calls.filter(({ path }) => path === 'chat.getMessagesAfter')).toEqual([
        { path: 'chat.getMessagesAfter', input: { chatId, afterSeq: 10 } },
      ]);

      unmount();
      jest.advanceTimersByTime(1);
    });

    it('refetches a chat it holds no pages of to append to', async () => {
      testTrpc = createTestTrpc({
        'chat.chats': () => [chatRow(chatId, 12, 3)],
        'chat.hiddenChats': () => [],
      });
      const { trpc, queryClient } = testTrpc;
      queryClient.setQueryData(trpc.chat.chats.queryKey({}), [chatRow(chatId, 10, 3)] as never);
      const detailsKey = trpc.chat.chatDetails.queryKey({ chatId });
      queryClient.setQueryData(detailsKey, {} as never);
      const invalidations = setup(chatId);
      // the chat was never opened on this device: no page of it is cached to append to
      queryClient.removeQueries({ queryKey: rootMessagesKey(chatId) });
      const { unmount } = renderSSE([chatId]);
      jest.advanceTimersByTime(1);

      triggerResync();

      // nothing to append to, so the chat is not asked for messages but refetched whole
      await waitFor(() => expect(invalidations(detailsKey)).toBe(1));
      expect(testTrpc.calls.filter(({ path }) => path === 'chat.getMessagesAfter')).toEqual([]);

      unmount();
      jest.advanceTimersByTime(1);
    });

    it('falls back to the full refetch when the lists cannot be read', async () => {
      testTrpc = createTestTrpc({
        'chat.chats': () => {
          throw new Error('offline');
        },
        'chat.hiddenChats': () => {
          throw new Error('offline');
        },
      });
      const { trpc, queryClient } = testTrpc;
      const chatsKey = trpc.chat.chats.queryKey({});
      const hiddenKey = trpc.chat.hiddenChats.queryKey({});
      queryClient.setQueryData(chatsKey, [chatRow(chatId, 10, 3)] as never);
      queryClient.setQueryData(hiddenKey, []);
      const detailsKey = trpc.chat.chatDetails.queryKey({ chatId });
      queryClient.setQueryData(detailsKey, {} as never);
      const flagsKey = trpc.chat.getFeatureFlags.queryKey();
      queryClient.setQueryData(flagsKey, {} as never);
      const messageKey = trpc.chat.getMessage.queryKey({ messageId: 'message-1' });
      queryClient.setQueryData(messageKey, {} as never);
      const invalidations = setup(chatId);
      const { unmount } = renderSSE([chatId]);
      jest.advanceTimersByTime(1);

      triggerResync();

      // the gap could have covered anything: every read of the chat asks again
      await waitFor(() => expect(invalidations(flagsKey)).toBe(1));
      // the failed reads mark the lists stale themselves, so no further event marks them
      expect(queryClient.getQueryState(chatsKey)?.isInvalidated).toBe(true);
      expect(queryClient.getQueryState(hiddenKey)?.isInvalidated).toBe(true);
      expect(invalidations(rootMessagesKey(chatId))).toBe(1);
      expect(invalidations(detailsKey)).toBe(1);
      expect(invalidations(messageKey)).toBe(1);

      unmount();
      jest.advanceTimersByTime(1);
    });

    it('leaves a chat this screen does not show alone', async () => {
      testTrpc = createTestTrpc({
        'chat.chats': () => [chatRow(chatId, 10, 3), chatRow(otherChatId, 99, 9)],
        'chat.hiddenChats': () => [],
      });
      const { trpc, queryClient } = testTrpc;
      const chatsKey = trpc.chat.chats.queryKey({});
      queryClient.setQueryData(chatsKey, [
        chatRow(chatId, 10, 3),
        chatRow(otherChatId, 5, 5),
      ] as never);
      queryClient.setQueryData(rootMessagesKey(otherChatId), { pages: [], pageParams: [] });
      const invalidations = setup(chatId);
      // subscribed to the one chat, the other one belongs to a screen that is not open
      const { unmount } = renderSSE([chatId]);
      jest.advanceTimersByTime(1);

      triggerResync();

      // the refetched list holds both rows; the chat this screen does not show stays alone
      await waitFor(() =>
        expect(queryClient.getQueryData(chatsKey)).toEqual([
          chatRow(chatId, 10, 3),
          chatRow(otherChatId, 99, 9),
        ]),
      );
      expect(invalidations(rootMessagesKey(otherChatId))).toBe(0);
      expect(testTrpc.calls.filter(({ path }) => path === 'chat.getMessagesAfter')).toEqual([]);

      unmount();
      jest.advanceTimersByTime(1);
    });
  });
});
