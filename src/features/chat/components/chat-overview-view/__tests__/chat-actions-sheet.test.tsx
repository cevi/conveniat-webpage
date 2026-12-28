/**
 * @jest-environment jsdom
 */

import { ChatActionsSheet } from '@/features/chat/components/chat-overview-view/chat-actions-sheet';
import type { ChatWithMessagePreview } from '@/features/chat/types/api-dto-types';
import { fireEvent, render, screen } from '@testing-library/react';
import type React from 'react';

const hideChat = jest.fn();
const unhideChat = jest.fn();
jest.mock('@/features/chat/context/hide-chat-context', () => ({
  useHideChatContext: (): object => ({ hideChat, unhideChat }),
}));
jest.mock('@/features/chat/components/chat-details-view/leave-chat', () => ({
  LeaveChatDialog: (): React.ReactNode => <p>Frage zum Verlassen</p>,
}));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));

const group: ChatWithMessagePreview = {
  id: 'chat-1',
  name: 'Hofleitung Züri 11',
  status: 'OPEN',
  chatType: 'GROUP',
  lastUpdate: new Date(2027, 6, 24),
  unreadCount: 0,
  messageCount: 3,
  userChatPermission: 'OWNER',
};

const onClose = jest.fn();

const renderSheet = (
  chat: Partial<ChatWithMessagePreview> = {},
  properties: Partial<React.ComponentProps<typeof ChatActionsSheet>> = {},
): void => {
  render(
    <ChatActionsSheet
      chat={{ ...group, ...chat }}
      onClose={onClose}
      actions={{
        pin: jest.fn(),
        mute: jest.fn(),
        markUnread: jest.fn(),
        hasFailed: false,
        dismissFailure: jest.fn(),
      }}
      locale="de"
      {...properties}
    />,
  );
};

/** the labels of each group of actions, top to bottom */
const actionGroups = (): (string | null)[][] =>
  screen
    .getAllByRole('list')
    .map((list) => [...list.querySelectorAll('li')].map((row) => row.textContent));

beforeEach(() => jest.clearAllMocks());

describe('ChatActionsSheet', () => {
  it('offers its owner to hide a group among the neutral actions, and to leave it below', () => {
    renderSheet();

    expect(actionGroups()).toEqual([
      ['Oben anheften', 'Stummschalten', 'Als ungelesen markieren', 'Ausblenden', 'Gruppen-Infos'],
      ['Gruppe verlassen'],
    ]);
    // closing it for everyone is the details' to offer, where it says what it does
    expect(screen.queryByText(/schliessen/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Ausblenden' }));
    expect(hideChat).toHaveBeenCalledWith('chat-1');
    expect(onClose).toHaveBeenCalled();
  });

  it('asks before it leaves the group', () => {
    renderSheet();
    fireEvent.click(screen.getByRole('button', { name: 'Gruppe verlassen' }));
    expect(screen.getByText('Frage zum Verlassen')).toBeInTheDocument();
  });

  it('puts a hidden chat back instead of hiding or pinning it', () => {
    renderSheet({}, { isHidden: true });

    expect(actionGroups()[0]).toEqual([
      'Stummschalten',
      'Als ungelesen markieren',
      'Einblenden',
      'Gruppen-Infos',
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Einblenden' }));
    expect(unhideChat).toHaveBeenCalledWith('chat-1');
  });

  it.each([
    ['an announcement channel', { chatType: 'ANNOUNCEMENT' }, false],
    ['an open Notfall', { chatType: 'EMERGENCY' }, false],
    ['a closed Notfall', { chatType: 'EMERGENCY', status: 'CLOSED' }, true],
    ['a private chat', { chatType: 'ONE_TO_ONE' }, true],
    ['a closed group', { isArchived: true }, true],
    ['a group closed from the admin panel', { status: 'CLOSED' }, true],
  ] as const)('decides for %s whether it can be hidden', (_, chat, canHide) => {
    renderSheet(chat);
    expect(screen.queryAllByRole('button', { name: 'Ausblenden' })).toHaveLength(canHide ? 1 : 0);
    expect(screen.queryByRole('button', { name: 'Gruppe verlassen' })).toBeNull();
  });

  it.each(['EMERGENCY', 'SUPPORT_GROUP'] as const)(
    'does not mute a chat of type %s',
    (chatType) => {
      renderSheet({ chatType });
      expect(screen.queryByRole('button', { name: 'Stummschalten' })).toBeNull();
    },
  );

  describe('on a desktop', () => {
    afterEach(() => {
      Reflect.deleteProperty(globalThis, 'matchMedia');
      jest.restoreAllMocks();
    });

    it('opens under the row it belongs to, inside the window', () => {
      Object.defineProperty(globalThis, 'matchMedia', {
        configurable: true,
        value: (query: string) => ({
          matches: query === '(min-width: 1280px)',
          addEventListener: jest.fn(),
          removeEventListener: jest.fn(),
        }),
      });
      Object.defineProperty(globalThis, 'innerHeight', { configurable: true, value: 1000 });
      Object.defineProperty(globalThis, 'innerWidth', { configurable: true, value: 1440 });
      const row = document.createElement('a');
      jest
        .spyOn(row, 'getBoundingClientRect')
        .mockReturnValue({ top: 100, bottom: 172, right: 400 } as DOMRect);

      renderSheet({}, { anchor: row });

      // 480px wide, it would leave the window if its right edge stayed on the row's
      expect(screen.getByRole('dialog')).toHaveStyle({ top: '180px', right: '952px' });
    });
  });
});
