/**
 * @jest-environment jsdom
 */

import { applyMessageDeletion } from '@/features/chat/hooks/use-delete-message';
import { createTestTrpc } from '@/trpc/test-trpc';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);

const chatWith = (id: string, unreadCount = 0): object => ({
  id,
  unreadCount,
  lastMessage: { id: `last-of-${id}`, messagePreview: 'Hoi zäme' },
});

describe('applyMessageDeletion', () => {
  it.each(['chats', 'hiddenChats'] as const)(
    'changes the preview of the chat it was the last message of in %s',
    (list) => {
      const { trpc, queryClient } = createTestTrpc();
      const queryKey = trpc.chat[list].queryKey({});
      queryClient.setQueryData(queryKey, [chatWith('a'), chatWith('b')] as never);

      applyMessageDeletion(
        { trpc, queryClient },
        { chatId: 'a', messageId: 'last-of-a', deletedAt: new Date() },
      );

      const previews = queryClient
        .getQueryData<{ lastMessage: { messagePreview: unknown } }[]>(queryKey)
        ?.map((chat) => chat.lastMessage.messagePreview);
      expect(previews).toEqual([expect.objectContaining({ de: 'Nachricht gelöscht' }), 'Hoi zäme']);
    },
  );

  it.each(['chats', 'hiddenChats'] as const)(
    'has %s fetched again while the chat counts unread messages',
    (list) => {
      const { trpc, queryClient } = createTestTrpc();
      const queryKey = trpc.chat[list].queryKey({});
      queryClient.setQueryData(queryKey, [chatWith('a', 2)] as never);

      applyMessageDeletion(
        { trpc, queryClient },
        { chatId: 'a', messageId: 'an-older-one', deletedAt: new Date() },
      );

      expect(queryClient.getQueryState(queryKey)?.isInvalidated).toBe(true);
    },
  );

  it('has the forum post of a deleted comment fetched again, and no other', () => {
    const { trpc, queryClient } = createTestTrpc();
    const keyOf = (postId: string): ReturnType<typeof trpc.forum.getForumPost.queryKey> =>
      trpc.forum.getForumPost.queryKey({ postId });
    queryClient.setQueryData(keyOf('post'), { answerCommentId: 'comment' } as never);
    queryClient.setQueryData(keyOf('other'), { answerCommentId: null } as never);

    applyMessageDeletion(
      { trpc, queryClient },
      { chatId: 'topic', messageId: 'comment', parentId: 'post', deletedAt: new Date() },
    );

    expect(queryClient.getQueryState(keyOf('post'))?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(keyOf('other'))?.isInvalidated).toBe(false);
  });
});
