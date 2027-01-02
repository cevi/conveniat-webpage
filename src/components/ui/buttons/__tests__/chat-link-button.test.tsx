/** @jest-environment jsdom */

import { ChatLinkButton } from '@/components/ui/buttons/chat-link-button';
import { fireEvent, render, screen } from '@testing-library/react';

const mockPush = jest.fn();
const mockCreateChat = jest.fn();
const mockUseAuthStatus = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: (): unknown => ({ push: mockPush }) }));
jest.mock('@/hooks/use-auth-status', () => ({
  useAuthStatus: (): unknown => mockUseAuthStatus(),
}));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
jest.mock('@/trpc/client', () => ({
  useTRPC: (): unknown => ({ chat: { createChat: { mutationOptions: (): unknown => ({}) } } }),
}));
jest.mock('@tanstack/react-query', () => ({
  useMutation: (): unknown => ({ mutate: mockCreateChat, isPending: false, isError: false }),
}));

describe('ChatLinkButton', () => {
  beforeEach(() => jest.clearAllMocks());

  it('takes a guest to the chats, which ask for the login', () => {
    mockUseAuthStatus.mockReturnValue('unauthenticated');
    render(<ChatLinkButton userId="lena" />);
    fireEvent.click(screen.getByRole('button'));

    expect(mockPush).toHaveBeenCalledWith('/app/chat');
    expect(mockCreateChat).not.toHaveBeenCalled();
  });

  it('opens the chat of somebody who is logged in', () => {
    mockUseAuthStatus.mockReturnValue('authenticated');
    render(<ChatLinkButton userId="lena" />);
    fireEvent.click(screen.getByRole('button'));

    expect(mockCreateChat).toHaveBeenCalledWith({ members: [{ userId: 'lena' }] });
  });
});
