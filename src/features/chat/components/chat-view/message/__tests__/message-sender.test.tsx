/**
 * @jest-environment jsdom
 */
import type { ChatMessage } from '@/features/chat/api/types';
import { MessageComponent } from '@/features/chat/components/chat-view/message';
import { createTestTrpc } from '@/trpc/test-trpc';
import { render, screen } from '@testing-library/react';
import type React from 'react';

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
  useChatActions: (): object => ({ renderMessageFooter: (): null => null }),
}));
jest.mock('@/features/chat/components/chat-view/message/sender-avatar', () => ({
  SenderAvatar: ({ name }: { name: string }): React.ReactNode => (
    <div data-testid="avatar">{name}</div>
  ),
}));

const message = (overrides: object = {}): ChatMessage =>
  ({
    id: 'message-1',
    createdAt: new Date(2027, 6, 26, 18, 42),
    messagePayload: 'Ich bringe die Trage mit.',
    senderId: 'lea',
    senderName: 'Lea Graf',
    status: 'STORED',
    type: 'TEXT_MSG',
    ...overrides,
  }) as unknown as ChatMessage;

const show = (chatType: string, shown: ChatMessage = message(), isCurrentUser = false): void => {
  const { wrapper } = createTestTrpc({
    'chat.user': () => 'anna',
    'chat.getMessageTranslation': () => ({}),
    'chat.chatDetails': () => ({
      type: chatType,
      status: 'OPEN',
      capabilities: [],
      members: [],
    }),
  });
  render(
    <MessageComponent
      message={shown}
      isCurrentUser={isCurrentUser}
      chatType={chatType}
      locale="de"
    />,
    { wrapper },
  );
};

describe('who wrote a message', () => {
  it.each(['GROUP', 'COURSE_GROUP', 'EMERGENCY', 'FORUM', 'FORUM_CONVERSATION'])(
    'shows the name and the avatar in a %s chat',
    (chatType) => {
      show(chatType);

      expect(screen.getByText('Lea Graf', { selector: 'span' })).toBeInTheDocument();
      expect(screen.getByTestId('avatar')).toBeInTheDocument();
    },
  );

  it.each([
    ['a private chat', 'ONE_TO_ONE'],
    ['a channel', 'ANNOUNCEMENT'],
    ['a chat whose type is not known yet', ''],
  ])('names nobody in %s', (_, chatType) => {
    show(chatType);

    expect(screen.getByText('Ich bringe die Trage mit.')).toBeInTheDocument();
    expect(screen.queryByText('Lea Graf')).toBeNull();
    expect(screen.queryByTestId('avatar')).toBeNull();
  });

  it('leaves the own messages of an alert without name and avatar', () => {
    show('EMERGENCY', message(), true);

    expect(screen.queryByText('Lea Graf')).toBeNull();
    expect(screen.queryByTestId('avatar')).toBeNull();
  });

  it.each([
    ['the automatic reply', 'ALERT_RESPONSE', { message: 'Ruf an.', phoneNumber: '+41 44 000' }],
    ['a system message', 'SYSTEM_MSG', 'Einsatzzentrale alarmiert'],
  ])('shows no avatar next to %s of an alert', (_, type, messagePayload) => {
    show(
      'EMERGENCY',
      message({ type, messagePayload, senderId: undefined, senderName: undefined }),
    );

    expect(screen.queryByTestId('avatar')).toBeNull();
  });
});
