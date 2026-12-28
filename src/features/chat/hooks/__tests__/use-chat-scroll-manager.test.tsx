/**
 * @jest-environment jsdom
 */
import type { ChatMessage } from '@/features/chat/api/types';
import {
  messageRowProperties,
  useChatScrollManager,
} from '@/features/chat/hooks/use-chat-scroll-manager';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type React from 'react';
import { useRef } from 'react';

const VIEW_HEIGHT = 500;

/** The heights of the messages; jsdom lays nothing out, so the test does. */
let heights: number[];
let scrollTop: number;
let resized: () => void;

const contentHeight = (): number => heights.reduce((sum, height) => sum + height, 0);
const topOf = (index: number): number =>
  heights.slice(0, index).reduce((sum, height) => sum + height, 0) - scrollTop;

beforeEach(() => {
  heights = [400, 400, 400, 400];
  scrollTop = 0;
  globalThis.ResizeObserver = class {
    constructor(callback: ResizeObserverCallback) {
      resized = (): void => callback([], this);
    }
    observe = jest.fn();
    unobserve = jest.fn();
    disconnect = jest.fn();
  };
  jest.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: Element,
  ) {
    const index = (this as HTMLElement).dataset['index'];
    return { top: index === undefined ? 0 : topOf(Number(index)) } as DOMRect;
  });
  Element.prototype.scrollIntoView = (): void => {
    scrollTop = contentHeight() - VIEW_HEIGHT;
  };
  for (const [name, get] of Object.entries({
    scrollHeight: contentHeight,
    clientHeight: (): number => VIEW_HEIGHT,
  })) {
    Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get });
  }
  Object.defineProperty(HTMLElement.prototype, 'scrollTop', {
    configurable: true,
    get: () => scrollTop,
    set: (value: number) => {
      scrollTop = value;
    },
  });
});
afterEach(() => jest.restoreAllMocks());

const messages = [0, 1, 2, 3].map((id) => ({ id: String(id) })) as unknown as ChatMessage[];

const List: React.FC<{ firstUnread?: number; isLoading?: boolean }> = ({
  firstUnread,
  isLoading = false,
}) => {
  const unread = useRef<HTMLDivElement>(null);
  const { scrollContainerReference, messagesEndReference, handleScroll } = useChatScrollManager({
    sortedMessages: isLoading ? [] : messages,
    isFetchingNextPage: false,
    currentUserId: 'anna',
    typingCount: 0,
    initialAnchorReference: unread,
  });
  if (isLoading) return <p>lädt</p>;
  return (
    <div ref={scrollContainerReference} onScroll={handleScroll} data-testid="list">
      <div>
        {messages.map((message, index) => (
          <div
            key={message.id}
            data-index={index}
            ref={index === firstUnread ? unread : undefined}
            {...messageRowProperties}
          />
        ))}
        <div ref={messagesEndReference} />
      </div>
    </div>
  );
};

const scrollTo = (position: number): void => {
  scrollTop = position;
  fireEvent.scroll(screen.getByTestId('list'));
};
const photoGrows = (index: number, height: number): void => {
  heights[index] = height;
  act(() => resized());
};

describe('useChatScrollManager when a photo changes its height', () => {
  it('stays at the bottom of a chat opened there, also one that had to load first', () => {
    const { rerender } = render(<List isLoading />);
    rerender(<List />);

    photoGrows(1, 700);

    expect(scrollTop).toBe(contentHeight() - VIEW_HEIGHT);
  });

  it('keeps the first unread message in place when a photo above it grows', () => {
    render(<List firstUnread={2} />);
    fireEvent.scroll(screen.getByTestId('list'));
    const before = topOf(2);

    photoGrows(0, 650);

    expect(topOf(2)).toBe(before);
  });

  it('leaves the reader alone when a photo below them grows', () => {
    render(<List />);
    scrollTo(400);

    photoGrows(3, 900);

    expect(scrollTop).toBe(400);
  });

  it('does not correct a list the browser has already moved', () => {
    render(<List />);
    scrollTo(800);

    scrollTop += 250;
    photoGrows(0, 650);

    expect(scrollTop).toBe(1050);
  });

  it('does not undo a scroll that has not been reported yet', () => {
    render(<List />);
    scrollTo(800);

    scrollTop = 300;
    photoGrows(3, 500);

    expect(scrollTop).toBe(300);
  });
});
