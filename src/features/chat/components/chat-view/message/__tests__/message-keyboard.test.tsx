/**
 * @jest-environment jsdom
 */
import type { ChatMessage } from '@/features/chat/api/types';
import { MessageComponent } from '@/features/chat/components/chat-view/message';
import { createTestTrpc } from '@/trpc/test-trpc';
import { act, fireEvent, render, screen } from '@testing-library/react';

jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
jest.mock('@/features/chat/context/chat-id-context', () => ({
  useChatId: (): string => 'chat-1',
}));
jest.mock('@/features/chat/context/chat-actions-context', () => ({
  useChatActions: (): object => ({
    renderMessageFooter: (): null => null,
    extraMessageActions: (): never[] => [],
  }),
}));
const message = {
  id: 'message-1',
  createdAt: new Date(2027, 6, 26, 18, 42),
  messagePayload: 'Ich bringe die Trage mit.',
  senderId: 'lea',
  senderName: 'Lea Graf',
  status: 'STORED',
  type: 'TEXT_MSG',
} as unknown as ChatMessage;

const showBubble = (): HTMLElement => {
  const { wrapper } = createTestTrpc({
    'chat.user': () => 'anna',
    'chat.chatDetails': () => ({
      type: 'ONE_TO_ONE',
      status: 'OPEN',
      capabilities: [],
      members: [],
    }),
  });
  render(
    <MessageComponent message={message} isCurrentUser={false} chatType="ONE_TO_ONE" locale="de" />,
    { wrapper },
  );
  const bubble = screen
    .getByText('Ich bringe die Trage mit.')
    .closest<HTMLElement>('[tabindex="0"]');
  if (bubble === null) throw new Error('the bubble takes no focus');
  return bubble;
};

const actionsButton = (): HTMLElement | null =>
  screen.queryByRole('button', { name: 'Aktionen zur Nachricht' });

describe('the actions of a message from the keyboard', () => {
  it('shows their button while the message has the focus', () => {
    const bubble = showBubble();
    expect(actionsButton()).toBeNull();

    act(() => bubble.focus());
    expect(actionsButton()).toBeInTheDocument();

    // on to the button itself, which must not take it away
    act(() => actionsButton()?.focus());
    expect(actionsButton()).toHaveFocus();

    act(() => actionsButton()?.blur());
    expect(actionsButton()).toBeNull();
  });

  it('opens them from that button', () => {
    const bubble = showBubble();
    act(() => bubble.focus());
    fireEvent.click(screen.getByRole('button', { name: 'Aktionen zur Nachricht' }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('names the shortcut that opens them', () => {
    expect(showBubble()).toHaveAccessibleDescription(
      'Umschalt+F10 öffnet die Aktionen zur Nachricht',
    );
  });
});
