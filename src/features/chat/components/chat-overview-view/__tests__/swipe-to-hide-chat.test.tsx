/**
 * @jest-environment jsdom
 */

import { SwipeToHideChat } from '@/features/chat/components/chat-overview-view/swipe-to-hide-chat';
import type { ChatWithMessagePreview } from '@/features/chat/types/api-dto-types';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type React from 'react';

const hideChat = jest.fn();
const unhideChat = jest.fn();
jest.mock('@/features/chat/context/hide-chat-context', () => ({
  useHideChatContext: (): object => ({ hideChat, unhideChat }),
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
  userChatPermission: 'MEMBER',
};

const renderRow = (
  chat: Partial<ChatWithMessagePreview> = {},
  mode?: React.ComponentProps<typeof SwipeToHideChat>['mode'],
): void => {
  render(
    <SwipeToHideChat chat={{ ...group, ...chat }} {...(mode === undefined ? {} : { mode })}>
      <p>{group.name}</p>
    </SwipeToHideChat>,
  );
};

/** framer-motion reads the pointer once per frame */
const nextFrame = (): Promise<void> =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 40));
  });

/** jsdom has no PointerEvent; a mouse event of the same name carries the position as well */
const firePointer = (type: string, target: Element | Document, clientX: number): void => {
  fireEvent(
    target,
    new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX, clientY: 20 }),
  );
};

/** Drags the row sideways by `distance`, in a few steps like a finger, without letting go. */
const drag = async (distance: number): Promise<void> => {
  firePointer('pointerdown', screen.getByText(group.name), 700);
  await nextFrame();
  for (const part of [0.2, 0.6, 1]) {
    firePointer('pointermove', document, 700 + distance * part);
    await nextFrame();
  }
};

const letGo = async (distance: number): Promise<void> => {
  firePointer('pointerup', document, 700 + distance);
  await nextFrame();
};

const swipe = async (distance: number): Promise<void> => {
  await drag(distance);
  await letGo(distance);
};

const setRowWidth = (width: number): void => {
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
    configurable: true,
    value: width,
  });
};

const originalOffsetWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth');

beforeEach(() => {
  jest.clearAllMocks();
  setRowWidth(390);
});
afterAll(() => {
  if (originalOffsetWidth !== undefined) {
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', originalOffsetWidth);
  }
});

describe('SwipeToHideChat', () => {
  it('hides the chat with a swipe to the left', async () => {
    renderRow();
    await swipe(-180);

    expect(hideChat).toHaveBeenCalledTimes(1);
    expect(hideChat).toHaveBeenCalledWith('chat-1');
    expect(unhideChat).not.toHaveBeenCalled();
  });

  it.each([
    ['a short swipe', -80],
    ['a swipe to the right', 180],
  ])('keeps the chat after %s', async (_, distance) => {
    renderRow();
    await swipe(distance);

    expect(hideChat).not.toHaveBeenCalled();
  });

  it.each([
    ['an announcement channel', { chatType: 'ANNOUNCEMENT' }],
    ['an open Notfall', { chatType: 'EMERGENCY' }],
  ] as const)('does not move %s', async (_, chat) => {
    renderRow(chat);
    await swipe(-180);

    expect(screen.queryByText('Ausblenden')).toBeNull();
    expect(hideChat).not.toHaveBeenCalled();
  });

  it('puts a chat back among the hidden ones, a Notfall that is open again included', async () => {
    renderRow({ chatType: 'EMERGENCY' }, 'unhide');
    expect(screen.getByText('Einblenden')).toBeInTheDocument();
    await swipe(-180);

    expect(unhideChat).toHaveBeenCalledWith('chat-1');
    expect(hideChat).not.toHaveBeenCalled();
  });

  it.each([
    [240, true],
    [200, false],
  ])('shows on a wide row after %dpx what letting go there does', async (distance, reaches) => {
    // 35% of it are 224px, past the point where the row starts to lag behind the finger
    setRowWidth(640);
    renderRow();
    await drag(-distance);

    const isHighlighted =
      screen.getByText('Ausblenden').parentElement?.classList.contains('bg-chip') === true;
    await letGo(-distance);

    expect(isHighlighted).toBe(reaches);
    expect(hideChat).toHaveBeenCalledTimes(reaches ? 1 : 0);
  });
});
