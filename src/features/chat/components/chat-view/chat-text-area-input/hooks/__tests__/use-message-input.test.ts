/**
 * @jest-environment jsdom
 */

import { useMessageInput } from '@/features/chat/components/chat-view/chat-text-area-input/hooks/use-message-input';
import { createTestTrpc } from '@/trpc/test-trpc';
import { renderHook, waitFor } from '@testing-library/react';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
jest.mock('next/navigation', () => ({
  useSearchParams: (): URLSearchParams => new URLSearchParams(),
}));

let mockChatType = 'GROUP';
jest.mock('@/features/chat/hooks/use-chats', () => ({
  useChatDetail: (): object => ({ data: { type: mockChatType } }),
}));
jest.mock('@/features/chat/context/chat-id-context', () => ({
  useChatId: (): string => 'chat-1',
}));
jest.mock('@/features/chat/context/chat-actions-context', () => ({
  useChatActions: (): object => ({}),
}));
jest.mock('@/features/chat/hooks/use-chat-draft', () => ({
  getChatDraftKey: (): string => 'draft',
  useChatDraft: (): void => {},
}));
const mockMutate = jest.fn();
jest.mock('@/features/chat/hooks/use-message-send', () => ({
  useMessageSend: (): object => ({ mutate: mockMutate }),
}));
jest.mock('@/features/chat/hooks/use-typing', () => ({
  useTypingSignal: (): jest.Mock => jest.fn(),
}));

describe('the composer while messaging is switched off', () => {
  beforeEach(() => mockMutate.mockClear());

  it.each([
    ['GROUP', true],
    ['EMERGENCY', false],
  ])('in a chat of type %s, disabled is %s', async (type, isDisabled) => {
    mockChatType = type;
    const getFeatureFlags = jest.fn(() => [{ key: 'send_messages', isEnabled: false }]);
    const { wrapper, queryClient } = createTestTrpc({ 'chat.getFeatureFlags': getFeatureFlags });
    const { result } = renderHook(() => useMessageInput(), { wrapper });

    await waitFor(() => {
      expect(getFeatureFlags).toHaveBeenCalled();
      expect(queryClient.isFetching()).toBe(0);
    });
    await waitFor(() => expect(result.current.isGlobalMessagingDisabled).toBe(isDisabled));
    expect(result.current.textareaProps.disabled).toBe(isDisabled);

    result.current.sendText('Ich bin beim Sanitätszelt');
    expect(mockMutate).toHaveBeenCalledTimes(isDisabled ? 0 : 1);
  });
});
