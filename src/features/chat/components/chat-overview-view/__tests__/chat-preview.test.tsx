/**
 * @jest-environment jsdom
 */

import { ChatPreview } from '@/features/chat/components/chat-overview-view/chat-preview';
import type { ChatWithMessagePreview } from '@/features/chat/types/api-dto-types';
import { createTestTrpc } from '@/trpc/test-trpc';
import { render, screen } from '@testing-library/react';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
jest.mock('next/navigation', () => ({
  ...jest.requireActual<typeof import('next/navigation')>('next/navigation'),
  useSearchParams: (): URLSearchParams => new URLSearchParams(),
}));

const group: ChatWithMessagePreview = {
  id: 'chat-1',
  name: 'Hofleitung Züri 11',
  status: 'OPEN',
  chatType: 'GROUP',
  lastUpdate: new Date(2027, 6, 24),
  unreadCount: 0,
  messageCount: 3,
  userChatPermission: 'MEMBER',
};

const renderPreview = (
  chat: Partial<ChatWithMessagePreview> = {},
  isHiddenResult?: boolean,
): void => {
  const { trpc, queryClient, wrapper } = createTestTrpc();
  queryClient.setQueryData(trpc.chat.user.queryKey({}), 'user-me');
  render(
    <ChatPreview
      chat={{ ...group, ...chat }}
      {...(isHiddenResult === undefined ? {} : { isHiddenResult })}
    />,
    { wrapper },
  );
};

describe('ChatPreview', () => {
  it.each([
    ['closed for everyone', { isArchived: true }, 1],
    ['of a finished case', { status: 'CLOSED' }, 1],
    ['that is open, from a list without the field', {}, 0],
  ] as const)('shows whether a chat %s is locked', (_, chat, locks) => {
    renderPreview(chat);
    expect(screen.queryAllByRole('img', { name: 'Geschlossen' })).toHaveLength(locks);
  });

  it('says of a search result that the user hid it, and of no other chat', () => {
    renderPreview({}, true);
    expect(screen.getByText('Ausgeblendet')).toBeInTheDocument();
  });

  it('shows no such badge in the lists', () => {
    renderPreview();
    expect(screen.queryByText('Ausgeblendet')).toBeNull();
  });
});
