/**
 * @jest-environment jsdom
 */

import { toast } from '@/components/ui/toast';
import { useHideChatMutation } from '@/features/chat/hooks/use-hide-chat-mutation';
import type { ChatWithMessagePreview } from '@/features/chat/types/api-dto-types';
import type { ProcedureHandler, TestTrpc } from '@/trpc/test-trpc';
import { createTestTrpc, testTrpcError } from '@/trpc/test-trpc';
import { act, renderHook, waitFor } from '@testing-library/react';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
jest.mock('@/components/ui/toast', () => ({ toast: { error: jest.fn() } }));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));

const chat = (id: string, day: number, rest: Partial<ChatWithMessagePreview> = {}): object => ({
  id,
  name: id,
  lastUpdate: new Date(2027, 6, day),
  ...rest,
});

const never = (): Promise<never> => new Promise(() => {});

interface Setup extends TestTrpc {
  setHidden: (chatId: string, hidden: boolean) => void;
  /** the ids in the user's list and among the hidden chats */
  lists: () => { visible: string[] | undefined; hidden: string[] | undefined };
  detailsHidden: (chatId: string) => boolean | undefined;
}

const setup = (
  { visible, hidden }: { visible: object[]; hidden?: object[] },
  hideChat: ProcedureHandler,
): Setup => {
  const testTrpc = createTestTrpc({ 'chat.hideChat': hideChat });
  const { trpc, queryClient, wrapper } = testTrpc;
  const chatsKey = trpc.chat.chats.queryKey({});
  const hiddenKey = trpc.chat.hiddenChats.queryKey({});
  queryClient.setQueryData(chatsKey, visible as never);
  if (hidden !== undefined) queryClient.setQueryData(hiddenKey, hidden as never);
  const { result } = renderHook(() => useHideChatMutation(), { wrapper });
  return {
    ...testTrpc,
    setHidden: (chatId, isHidden) => act(() => result.current.mutate({ chatId, hidden: isHidden })),
    lists: () => ({
      visible: queryClient.getQueryData(chatsKey)?.map(({ id }) => id),
      hidden: queryClient.getQueryData(hiddenKey)?.map(({ id }) => id),
    }),
    detailsHidden: (chatId) =>
      queryClient.getQueryData(trpc.chat.chatDetails.queryKey({ chatId }))?.isHidden,
  };
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

describe('useHideChatMutation', () => {
  it('moves the chat to the hidden ones at once, without its pin and unread mark but muted', async () => {
    const pinned = { isPinned: true, isPinnedByMe: true, isMarkedUnread: true, isMuted: true };
    const { setHidden, lists, trpc, queryClient } = setup(
      { visible: [chat('a', 9, pinned), chat('b', 8)], hidden: [chat('c', 7)] },
      never,
    );

    setHidden('a', true);

    await waitFor(() => expect(lists()).toEqual({ visible: ['b'], hidden: ['a', 'c'] }));
    expect(queryClient.getQueryData(trpc.chat.hiddenChats.queryKey({}))?.[0]).toMatchObject({
      isPinned: false,
      isPinnedByMe: false,
      isMarkedUnread: false,
      isMuted: true,
    });
  });

  it('puts an unhidden chat back where its last message has it', async () => {
    const { setHidden, lists } = setup(
      { visible: [chat('a', 9), chat('c', 7)], hidden: [chat('b', 8)] },
      never,
    );

    setHidden('b', false);

    await waitFor(() => expect(lists()).toEqual({ visible: ['a', 'b', 'c'], hidden: [] }));
  });

  it('does not make up a list of hidden chats that was never loaded', async () => {
    const { setHidden, lists } = setup({ visible: [chat('a', 9)] }, never);

    setHidden('a', true);

    await waitFor(() => expect(lists()).toEqual({ visible: [], hidden: undefined }));
  });

  it('puts back only the refused chat, as it was, and says why', async () => {
    let refuse: ((error: Error) => void) | undefined;
    const { setHidden, lists, detailsHidden, trpc, queryClient } = setup(
      { visible: [chat('a', 9, { isPinnedByMe: true })], hidden: [] },
      () =>
        new Promise((_, reject) => {
          refuse = reject;
        }),
    );
    const chatsKey = trpc.chat.chats.queryKey({});
    queryClient.setQueryData(trpc.chat.chatDetails.queryKey({ chatId: 'a' }), {
      id: 'a',
    } as never);
    setHidden('a', true);
    await waitFor(() => expect(lists().hidden).toEqual(['a']));
    expect(detailsHidden('a')).toBe(true);

    // meanwhile the stream adds a chat, which the rollback must not lose
    queryClient.setQueryData(chatsKey, [chat('new', 10)] as never);
    act(() => refuse?.(testTrpcError('INTERNAL_SERVER_ERROR')));

    await waitFor(() => expect(lists()).toEqual({ visible: ['new', 'a'], hidden: [] }));
    expect(queryClient.getQueryData(chatsKey)?.[1]?.isPinnedByMe).toBe(true);
    expect(detailsHidden('a')).toBe(false);
    expect(toast.error).toHaveBeenCalledWith('Chat konnte nicht ausgeblendet werden.', {
      action: { label: 'Nochmals', onClick: expect.any(Function) as unknown },
    });
  });

  it('offers no second try for a chat that cannot be hidden', async () => {
    const { setHidden, lists } = setup({ visible: [chat('a', 9)], hidden: [] }, () => {
      throw testTrpcError('BAD_REQUEST', { reason: 'cannotHideOpenSupport' });
    });

    setHidden('a', true);

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Offene Support-Chats können nicht ausgeblendet werden.',
        { action: undefined },
      ),
    );
    expect(lists()).toEqual({ visible: ['a'], hidden: [] });
  });

  it('sends an undo after the hide it takes back, and shows the chat meanwhile', async () => {
    let finishHide: (() => void) | undefined;
    const { setHidden, lists, calls } = setup({ visible: [chat('a', 9)], hidden: [] }, (input) =>
      (input as { hidden: boolean }).hidden
        ? new Promise<void>((resolve) => {
            finishHide = resolve;
          })
        : undefined,
    );

    setHidden('a', true);
    await waitFor(() => expect(calls).toHaveLength(1));
    setHidden('a', false);

    await waitFor(() => expect(lists()).toEqual({ visible: ['a'], hidden: [] }));
    expect(calls).toHaveLength(1);
    act(() => finishHide?.());
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]?.input).toEqual({ chatId: 'a', hidden: false });
    expect(lists()).toEqual({ visible: ['a'], hidden: [] });
  });
});
