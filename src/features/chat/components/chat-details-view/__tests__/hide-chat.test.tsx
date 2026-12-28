/**
 * @jest-environment jsdom
 */

import type { ChatDetails } from '@/features/chat/api/types';
import { HideChat } from '@/features/chat/components/chat-details-view/hide-chat';
import { fireEvent, render, screen } from '@testing-library/react';

const hideChat = jest.fn();
const unhideChat = jest.fn();
let mockDetails: Partial<ChatDetails> | undefined;
jest.mock('@/features/chat/context/hide-chat-context', () => ({
  useHideChatContext: (): object => ({ hideChat, unhideChat }),
}));
jest.mock('@/features/chat/hooks/use-chats', () => ({
  useChatDetail: (): object => ({ data: mockDetails }),
}));
jest.mock('@/features/chat/context/chat-id-context', () => ({ useChatId: (): string => 'chat-1' }));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));

beforeEach(() => jest.clearAllMocks());

describe('HideChat', () => {
  it.each([
    ['a chat in the list', { isHidden: false }],
    ['details cached before chats could be hidden', {}],
  ])('hides %s, without the red of something destroyed', (_, details) => {
    mockDetails = details;
    const { container } = render(<HideChat />);

    fireEvent.click(screen.getByRole('button', { name: /^Chat ausblenden/ }));

    expect(hideChat).toHaveBeenCalledWith('chat-1');
    expect(container.innerHTML).not.toMatch(/danger|red-/);
  });

  it('puts a hidden chat back', () => {
    mockDetails = { isHidden: true };
    render(<HideChat />);

    fireEvent.click(screen.getByRole('button', { name: /^Chat einblenden/ }));

    expect(unhideChat).toHaveBeenCalledWith('chat-1');
    expect(hideChat).not.toHaveBeenCalled();
  });
});
