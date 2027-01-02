/**
 * @jest-environment jsdom
 */

import type { ChatMessage } from '@/features/chat/api/types';
import { CHAT_PAGE_SIZE } from '@/features/chat/constants';
import { applyMessageReaction } from '@/features/chat/utils/apply-message-reaction';
import type { TestTrpc } from '@/trpc/test-trpc';
import { createTestTrpc } from '@/trpc/test-trpc';

const CHAT_ID = '550e8400-e29b-41d4-a716-446655440000';
const ANNA = { emoji: '👍', userId: 'anna', userName: 'Anna' };
const BEN = { emoji: '👍', userId: 'ben', userName: 'Ben' };

const message = (id: string, more: Partial<ChatMessage> = {}): ChatMessage => ({
  id,
  createdAt: new Date('2027-07-24T09:00:00Z'),
  messagePayload: { text: 'Hoi zäme' },
  senderId: 'carla',
  status: 'STORED',
  type: 'TEXT_MSG',
  reactions: [],
  ...more,
});

const listKeyOf = (
  { trpc }: TestTrpc,
  parentId?: string,
): ReturnType<TestTrpc['trpc']['chat']['infiniteMessages']['infiniteQueryKey']> =>
  trpc.chat.infiniteMessages.infiniteQueryKey({
    chatId: CHAT_ID,
    limit: CHAT_PAGE_SIZE,
    parentId,
  });

/** Caches a conversation or thread with one message per page. */
const cachePages = (test: TestTrpc, messages: ChatMessage[], parentId?: string): void => {
  test.queryClient.setQueryData(listKeyOf(test, parentId), {
    pageParams: messages.map(() => null),
    pages: messages.map((item) => ({ items: [item], nextCursor: undefined })),
  } as never);
};

const reactionsIn = (test: TestTrpc, parentId?: string): ChatMessage['reactions'][] =>
  test.queryClient
    .getQueryData(listKeyOf(test, parentId))
    ?.pages.flatMap((page) => page.items.map((item) => item.reactions)) ?? [];

const react = (test: TestTrpc, added: boolean, who = ANNA, parentId?: string): void => {
  applyMessageReaction(test, {
    chatId: CHAT_ID,
    messageId: 'message-1',
    parentId,
    reaction: { ...who, added },
  });
};

describe('applyMessageReaction', () => {
  it('adds the reaction on an older page and takes it back, without asking the server', () => {
    const test = createTestTrpc();
    cachePages(test, [message('message-2'), message('message-1', { reactions: [BEN] })]);

    react(test, true);
    // every mounted chat screen hears the event
    react(test, true);
    expect(reactionsIn(test)).toEqual([[], [BEN, ANNA]]);

    react(test, false);
    react(test, false);
    expect(reactionsIn(test)).toEqual([[], [BEN]]);
    expect(test.calls).toEqual([]);
  });

  it('reaches a reply in its thread and the message a thread header reads', () => {
    const test = createTestTrpc();
    cachePages(test, [message('message-1')], 'parent');
    const messageKey = test.trpc.chat.getMessage.queryKey({ messageId: 'message-1' });
    test.queryClient.setQueryData(messageKey, message('message-1'));

    react(test, true, ANNA, 'parent');

    expect(reactionsIn(test, 'parent')).toEqual([[ANNA]]);
    expect(test.queryClient.getQueryData(messageKey)?.reactions).toEqual([ANNA]);
  });

  it('reads a message of an older cache that has no reactions', () => {
    const test = createTestTrpc();
    cachePages(test, [message('message-1', { reactions: undefined as never })]);

    react(test, true);

    expect(reactionsIn(test)).toEqual([[ANNA]]);
  });

  it('does not bring a reaction back on a deleted message', () => {
    const test = createTestTrpc();
    cachePages(test, [message('message-1', { deletedAt: new Date() })]);

    react(test, true);

    expect(reactionsIn(test)).toEqual([[]]);
  });

  it('keeps the reaction when a load that read the messages before it ends after it', async () => {
    let answer: (() => void) | undefined;
    const test = createTestTrpc({
      'chat.infiniteMessages': () =>
        new Promise((resolve) => {
          answer = (): void => resolve({ items: [message('message-1')], nextCursor: undefined });
        }),
    });
    const load = test.queryClient.infiniteQuery(
      test.trpc.chat.infiniteMessages.infiniteQueryOptions(
        { chatId: CHAT_ID, limit: CHAT_PAGE_SIZE, parentId: undefined },
        { getNextPageParam: (page) => page.nextCursor },
      ),
    );
    await Promise.resolve();

    react(test, true);
    answer?.();
    await load;
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });

    expect(reactionsIn(test)).toEqual([[ANNA]]);
    expect(test.calls).toHaveLength(1);
  });

  it('leaves a message that already waits for a refetch marked stale', async () => {
    const test = createTestTrpc();
    const messageKey = test.trpc.chat.getMessage.queryKey({ messageId: 'message-1' });
    test.queryClient.setQueryData(messageKey, message('message-1'));
    await test.queryClient.invalidateQueries({ queryKey: messageKey });

    react(test, true);

    expect(test.queryClient.getQueryState(messageKey)?.isInvalidated).toBe(true);
  });
});
