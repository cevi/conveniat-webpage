/**
 * @jest-environment jsdom
 */

import { useLeaveChatMutation } from '@/features/chat/hooks/use-leave-chat-mutation';
import { createTestTrpc } from '@/trpc/test-trpc';
import { act, renderHook, waitFor } from '@testing-library/react';

const push = jest.fn();
jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
jest.mock('next/navigation', () => ({ useRouter: (): { push: jest.Mock } => ({ push }) }));

beforeEach(() => push.mockClear());

describe('useLeaveChatMutation', () => {
  it.each([
    ['returns to the list from the chat that was left', '/app/chat/a/details', 1],
    ['stays on another chat open beside the list', '/app/chat/b', 0],
  ])('%s, and takes the chat out of both lists', async (_, pathname, navigations) => {
    globalThis.history.replaceState(undefined, '', pathname);
    const { trpc, queryClient, wrapper } = createTestTrpc({ 'chat.leaveChat': () => {} });
    queryClient.setQueryData(trpc.chat.chats.queryKey({}), [{ id: 'a' }, { id: 'b' }] as never);
    queryClient.setQueryData(trpc.chat.hiddenChats.queryKey({}), [{ id: 'a' }] as never);
    const { result } = renderHook(() => useLeaveChatMutation(), { wrapper });

    act(() => result.current.mutate({ chatUuid: 'a' }));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(queryClient.getQueryData(trpc.chat.chats.queryKey({}))).toEqual([{ id: 'b' }]);
    expect(queryClient.getQueryData(trpc.chat.hiddenChats.queryKey({}))).toEqual([]);
    expect(push).toHaveBeenCalledTimes(navigations);
  });
});
