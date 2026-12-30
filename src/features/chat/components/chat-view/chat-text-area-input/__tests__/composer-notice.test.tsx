/**
 * @jest-environment jsdom
 */

import { ChatTextAreaInput } from '@/features/chat/components/chat-view/chat-text-area-input';
import { createTestTrpc } from '@/trpc/test-trpc';
import { fireEvent, render, screen } from '@testing-library/react';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));

let details: object;
jest.mock('@/features/chat/hooks/use-chats', () => ({
  useChatDetail: (): object => ({ data: details }),
}));
jest.mock('@/features/chat/context/chat-id-context', () => ({
  useChatId: (): string => 'chat-1',
}));
jest.mock('@/features/chat/context/chat-actions-context', () => ({
  useChatActions: (): object => ({}),
}));
const hideChat = jest.fn();
jest.mock('@/features/chat/context/hide-chat-context', () => ({
  useOptionalHideChatContext: (): object => ({ hideChat }),
}));

// what the composer sends with, which none of these chats gets to
jest.mock('@/features/chat/hooks/use-message-send', () => ({
  useMessageSend: (): object => ({}),
}));
jest.mock('@/features/chat/hooks/use-image-upload', () => ({
  useImageUpload: (): object => ({}),
}));
jest.mock(
  '@/features/chat/components/chat-view/chat-text-area-input/hooks/use-composer-edit',
  () => ({ useComposerEdit: (): object => ({}) }),
);
jest.mock(
  '@/features/chat/components/chat-view/chat-text-area-input/hooks/use-message-input',
  () => ({
    useMessageInput: (): object => ({ textareaProps: {}, isGlobalMessagingDisabled: false }),
  }),
);

const renderComposer = (chat: object): void => {
  details = {
    id: 'chat-1',
    type: 'GROUP',
    status: 'OPEN',
    archivedAt: null,
    capabilities: ['CAN_SEND_MESSAGES'],
    participants: [],
    ...chat,
  };
  const { wrapper } = createTestTrpc({ 'chat.user': () => 'anna' });
  render(<ChatTextAreaInput />, { wrapper });
};

const closedText = 'Dieser Chat ist geschlossen. Du kannst ihn weiterhin lesen.';

describe('the notice in place of the composer', () => {
  it.each([
    ['by its admin', { archivedAt: new Date(2027, 6, 24) }],
    ['from the admin panel', { status: 'CLOSED' }],
  ])('says that a group was closed %s and offers to hide it', (_, chat) => {
    renderComposer(chat);

    expect(screen.getByText(closedText)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ausblenden' }));
    expect(hideChat).toHaveBeenCalledWith('chat-1');
  });

  it.each(['GROUP', 'EMERGENCY'])(
    'does not call an open %s chat closed where only messaging is switched off',
    (type) => {
      renderComposer({ type, capabilities: [] });

      expect(screen.getByText('Nachrichten sind derzeit deaktiviert.')).toBeInTheDocument();
      expect(screen.queryByText(/geschlossen|abgeschlossen/)).toBeNull();
      expect(screen.queryByRole('button')).toBeNull();
    },
  );
});
