/**
 * @jest-environment jsdom
 */

import { toast } from '@/components/ui/toast';
import { useArchiveChatMutation } from '@/features/chat/hooks/use-archive-chat-mutation';
import type { ProcedureHandler, TestTrpc } from '@/trpc/test-trpc';
import { createTestTrpc, testTrpcError } from '@/trpc/test-trpc';
import { act, renderHook, waitFor } from '@testing-library/react';

const CHAT_ID = 'chat-avp-zueri-11';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
jest.mock('@/components/ui/toast', () => ({ toast: { error: jest.fn() } }));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

/** the hook beside a cached list and details of an open group */
const setup = (
  archiveChat: ProcedureHandler,
): TestTrpc & {
  close: () => void;
  isClosedInList: () => boolean | undefined;
  archivedAt: () => Date | null | undefined;
} => {
  const testTrpc = createTestTrpc({ 'chat.archiveChat': archiveChat });
  const { trpc, queryClient, wrapper } = testTrpc;
  const chatsKey = trpc.chat.chats.queryKey({});
  const detailsKey = trpc.chat.chatDetails.queryKey({ chatId: CHAT_ID });
  queryClient.setQueryData(chatsKey, [{ id: CHAT_ID }, { id: 'other' }] as never);
  queryClient.setQueryData(detailsKey, { id: CHAT_ID, archivedAt: null } as never);
  const { result } = renderHook(() => useArchiveChatMutation(), { wrapper });
  return {
    ...testTrpc,
    close: () => act(() => result.current.mutate({ chatUuid: CHAT_ID })),
    isClosedInList: () =>
      queryClient.getQueryData(chatsKey)?.find((chat) => chat.id === CHAT_ID)?.isArchived,
    archivedAt: () => queryClient.getQueryData(detailsKey)?.archivedAt,
  };
};

describe('useArchiveChatMutation', () => {
  it('shows the chat as closed at once and keeps it in the list', async () => {
    const { close, isClosedInList, archivedAt, trpc, queryClient, calls } = setup(
      () => new Promise(() => {}),
    );

    close();

    await waitFor(() => expect(isClosedInList()).toBe(true));
    expect(archivedAt()).toBeInstanceOf(Date);
    expect(queryClient.getQueryData(trpc.chat.chats.queryKey({}))).toHaveLength(2);
    expect(calls).toEqual([{ path: 'chat.archiveChat', input: { chatUuid: CHAT_ID } }]);
  });

  it('opens the chat again, says why and sends it again on "Nochmals"', async () => {
    const archiveChat = jest.fn().mockRejectedValueOnce(testTrpcError('INTERNAL_SERVER_ERROR'));
    const { close, isClosedInList, archivedAt } = setup(archiveChat);

    close();

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(isClosedInList()).toBe(false);
    expect(archivedAt()).toBeNull();
    const [[message, { action }]] = jest.mocked(toast.error).mock.calls as unknown as [
      [string, { action: { label: string; onClick: () => void } }],
    ];
    expect(message).toBe('Chat konnte nicht geschlossen werden.');
    expect(action.label).toBe('Nochmals');

    archiveChat.mockImplementationOnce(async () => {});
    act(() => action.onClick());
    await waitFor(() => expect(archiveChat).toHaveBeenCalledTimes(2));
    expect(archiveChat).toHaveBeenLastCalledWith({ chatUuid: CHAT_ID });
  });

  it('offers no second try once somebody else closed the chat', async () => {
    const { close } = setup(() => {
      throw testTrpcError('BAD_REQUEST', { reason: 'chatAlreadyClosed' });
    });

    close();

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Dieser Chat ist bereits geschlossen.', {
        action: undefined,
      }),
    );
  });
});
