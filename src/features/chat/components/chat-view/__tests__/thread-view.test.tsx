/**
 * @jest-environment jsdom
 */
import { ThreadView } from '@/features/chat/components/chat-view/thread-view';
import type { ProcedureHandler } from '@/trpc/test-trpc';
import { createTestTrpc, testTrpcError } from '@/trpc/test-trpc';
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type React from 'react';

jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
jest.mock('@/components/offline-banner', () => ({ OfflineBanner: (): null => null }));
jest.mock('@/features/chat/hooks/use-chats', () => ({
  useChatDetail: (): object => ({ data: { name: 'Cevi Uster' } }),
}));
jest.mock('@/features/chat/context/chat-id-context', () => ({
  useChatId: (): string => 'chat-1',
}));
jest.mock('@/features/chat/context/chat-actions-context', () => ({
  useChatActions: (): object => ({ threadHistory: ['thread-1'] }),
}));
// the replies and the composer, tested on their own
jest.mock('@/features/chat/components/chat-view/message-list', () => ({
  MessageList: ({ threadHeader }: { threadHeader?: React.ReactNode }): React.ReactNode =>
    threadHeader,
}));
jest.mock('@/features/chat/components/chat-view/chat-text-area-input', () => ({
  ChatTextAreaInput: (): null => null,
}));

const message = {
  id: 'thread-1',
  senderId: 'lea',
  senderName: 'Lea',
  createdAt: new Date(),
  messagePayload: { text: 'Wer bringt das Zelt?' },
};

const openThread = (getMessage: ProcedureHandler): void => {
  const { wrapper } = createTestTrpc({
    'chat.getMessage': getMessage,
    'chat.user': () => 'anna',
    'chat.markThreadAsRead': () => ({}),
  });
  render(<ThreadView threadId="thread-1" onClose={jest.fn()} />, { wrapper });
};

afterEach(() => act(() => onlineManager.setOnline(true)));

describe('a thread whose message is not there', () => {
  it('says that it could not be loaded, and loads on a retry', async () => {
    let isFailing = true;
    openThread(() => {
      if (isFailing) throw testTrpcError('INTERNAL_SERVER_ERROR');
      return message;
    });

    expect(await screen.findByText('Der Thread konnte nicht geladen werden')).toBeInTheDocument();

    isFailing = false;
    fireEvent.click(screen.getByRole('button', { name: /versuchen/i }));
    expect(await screen.findByText('Wer bringt das Zelt?')).toBeInTheDocument();
  });

  it('calls it offline, not failed, without a connection', async () => {
    onlineManager.setOnline(false);
    openThread(() => message);

    expect(await screen.findByText('Du bist offline')).toBeInTheDocument();
    expect(screen.queryByText('Der Thread konnte nicht geladen werden')).toBeNull();
  });
});
