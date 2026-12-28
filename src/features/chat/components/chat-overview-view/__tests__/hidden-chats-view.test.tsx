/**
 * @jest-environment jsdom
 */

import { HiddenChatsView } from '@/features/chat/components/chat-overview-view/hidden-chats-view';
import type { ChatWithMessagePreview } from '@/features/chat/types/api-dto-types';
import { fireEvent, render, screen } from '@testing-library/react';
import type React from 'react';

jest.mock('@/features/chat/context/hide-chat-context', () => ({
  useHideChatContext: (): object => ({ hideChat: jest.fn(), unhideChat: jest.fn() }),
}));
jest.mock('@/features/chat/components/chat-overview-view/chat-preview', () => ({
  ChatPreview: ({ chat }: { chat: ChatWithMessagePreview }): React.ReactNode => <p>{chat.name}</p>,
}));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));

const RULE = /Bei neuen Nachrichten erscheinen Chats wieder in deiner Liste, ausser/;

const onBack = jest.fn();

const renderView = (names: string[]): void => {
  const chats = names.map((name) => ({ id: name, name, chatType: 'GROUP', status: 'OPEN' }));
  render(
    <HiddenChatsView
      chats={chats as ChatWithMessagePreview[]}
      onBack={onBack}
      onOpenActions={jest.fn()}
      actionsHintId="hint"
      openChatId={undefined}
      locale="de"
    />,
  );
};

beforeEach(() => onBack.mockClear());

describe('HiddenChatsView', () => {
  it('lists the hidden chats and says what brings them back', () => {
    renderView(['Hofleitung Züri 11', 'Cevi Uster']);

    expect(screen.getByRole('heading', { name: 'Ausgeblendete Chats' })).toBeInTheDocument();
    expect(screen.getByText(RULE)).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText('Cevi Uster')).toBeInTheDocument();

    const back = screen.getByRole('button', { name: 'Zurück zu allen Chats' });
    expect(back).toHaveFocus();
    fireEvent.click(back);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('leads back to all chats once none is hidden', () => {
    renderView([]);

    expect(screen.getByText('Keine ausgeblendeten Chats')).toBeInTheDocument();
    expect(screen.queryByText(RULE)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Alle Chats zeigen' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
