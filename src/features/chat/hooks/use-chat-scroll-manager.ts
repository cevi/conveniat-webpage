'use client';

import type { ChatMessage } from '@/features/chat/api/types';
import type React from 'react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

interface ChatScrollManagerProperties {
  sortedMessages: ChatMessage[];
  isFetchingNextPage: boolean;
  currentUserId: string | undefined;
  /** People typing below the last message; their dots are followed like a new message. */
  typingCount: number;
  /**
   * Where the chat opens instead of at the bottom, e.g. the line above the first unread
   * message; empty when there is no such place.
   */
  initialAnchorReference?: React.RefObject<HTMLElement | null>;
  /**
   * Whether it is known yet if there is such a place. Until then the list waits at the bottom
   * and goes to the anchor once it is decided. Defaults to decided.
   */
  isInitialAnchorDecided?: boolean;
}

/** Room left above an anchor for the sticky day label. */
const ANCHOR_OFFSET_PX = 56;

const AT_BOTTOM_THRESHOLD_PX = 100;

/** Marks the row of a message in the list, for the reading position. */
export const messageRowProperties = { 'data-message-row': '' } as const;

/** The message at the top of the view, where it stands, and how far the list was scrolled. */
interface ReadingPosition {
  row: Element;
  top: number;
  scrollTop: number;
}

const readPosition = (container: HTMLElement): ReadingPosition | undefined => {
  const viewTop = container.getBoundingClientRect().top;
  for (const row of container.querySelectorAll('[data-message-row]')) {
    const { top } = row.getBoundingClientRect();
    if (top >= viewTop) return { row, top, scrollTop: container.scrollTop };
  }
  return undefined;
};

/**
 * Keeps the message list anchored: pinned to the bottom while the reader is there, left alone
 * while they read history, and steady when an older page is prepended or a photo gets its size
 * above them.
 *
 * Messages that arrive while the reader is scrolled up are counted instead of scrolled to, so
 * the list can offer a "new messages" jump without yanking the text they are reading.
 */
export const useChatScrollManager = ({
  sortedMessages,
  isFetchingNextPage,
  currentUserId,
  typingCount,
  initialAnchorReference,
  isInitialAnchorDecided = true,
}: ChatScrollManagerProperties): {
  scrollContainerReference: React.RefCallback<HTMLDivElement>;
  messagesEndReference: React.RefObject<HTMLDivElement | null>;
  handleScroll: () => void;
  isAtBottom: boolean;
  unseenCount: number;
  scrollToBottom: () => void;
} => {
  const containerReference = useRef<HTMLDivElement>(null);
  const readingPositionReference = useRef<ReadingPosition | undefined>(undefined);
  const messagesEndReference = useRef<HTMLDivElement>(null);
  const hasScrolledReference = useRef(false);
  const isAtBottomReference = useRef(true);
  const previousScrollHeightReference = useRef<number>(0);
  const previousLeadingIdsReference = useRef<(string | undefined)[]>([]);
  const previousLastIdReference = useRef<string | undefined>(undefined);
  const lastScrollTopReference = useRef(0);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const [unseenCount, setUnseenCount] = useState(0);

  const handleScroll = (): void => {
    const container = containerReference.current;
    if (!container) return;
    readingPositionReference.current = readPosition(container);
    // Shrinking the list (composer grows, keyboard opens) fires a scroll event without
    // moving it, and before the resize observer re-pins it. Only a real move decides
    // whether the reader left the bottom.
    if (container.scrollTop === lastScrollTopReference.current) return;
    lastScrollTopReference.current = container.scrollTop;
    const atBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight <
      AT_BOTTOM_THRESHOLD_PX;
    isAtBottomReference.current = atBottom;
    setIsAtBottom(atBottom);
    if (atBottom) setUnseenCount(0);
  };

  const scrollToBottom = useCallback((): void => {
    messagesEndReference.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  // Keep the reader's place when an older page is prepended. Only messages that moved down
  // mean a prepend: compensating for an appended one would push the view down by its height.
  // The second message is checked too, because a thread pins its root at index 0 whatever
  // page is loaded behind it.
  useLayoutEffect(() => {
    const container = containerReference.current;
    if (!container) return;

    const movedDown = (id: string | undefined, index: number): boolean =>
      id !== undefined && sortedMessages.findIndex((m) => m.id === id) > index;
    const wasPrepended =
      movedDown(previousLeadingIdsReference.current[0], 0) ||
      movedDown(previousLeadingIdsReference.current[1], 1);
    if (wasPrepended && previousScrollHeightReference.current > 0) {
      const heightDifference = container.scrollHeight - previousScrollHeightReference.current;
      if (heightDifference > 0) container.scrollTop += heightDifference;
    }

    previousScrollHeightReference.current = container.scrollHeight;
    previousLeadingIdsReference.current = [sortedMessages[0]?.id, sortedMessages[1]?.id];
  }, [sortedMessages, isFetchingNextPage]);

  // Initial scroll to bottom, follow new messages while at the bottom, count them otherwise.
  // Before paint: a chat opens in a navigation, whose passive effects run after the first
  // frame, so the conversation showed its oldest messages for a frame and then jumped.
  useLayoutEffect(() => {
    if (sortedMessages.length === 0) return;

    const previousLastId = previousLastIdReference.current;
    previousLastIdReference.current = sortedMessages.at(-1)?.id;

    if (!hasScrolledReference.current) {
      if (!isInitialAnchorDecided) {
        messagesEndReference.current?.scrollIntoView({ behavior: 'instant' });
        return;
      }
      hasScrolledReference.current = true;
      const anchor = initialAnchorReference?.current;
      const container = containerReference.current;
      if (anchor && container) {
        const offset =
          anchor.getBoundingClientRect().top -
          container.getBoundingClientRect().top -
          ANCHOR_OFFSET_PX;
        // the scroll event that follows decides whether the reader is still at the bottom
        container.scrollTop += offset;
        if (
          container.scrollHeight - container.scrollTop - container.clientHeight >=
          AT_BOTTOM_THRESHOLD_PX
        ) {
          isAtBottomReference.current = false;
        }
        return;
      }
      messagesEndReference.current?.scrollIntoView({ behavior: 'instant' });
      return;
    }

    if (isAtBottomReference.current) {
      messagesEndReference.current?.scrollIntoView({ behavior: 'instant' });
      return;
    }

    const previousLastIndex = sortedMessages.findIndex((m) => m.id === previousLastId);
    if (previousLastIndex === -1) return;
    const appended = sortedMessages.slice(previousLastIndex + 1);
    if (appended.length === 0) return;

    // the reader's own send takes them to it, wherever they were
    if (appended.some((m) => m.senderId === currentUserId)) {
      messagesEndReference.current?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    setUnseenCount((count) => count + appended.length);
  }, [sortedMessages, currentUserId, initialAnchorReference, isInitialAnchorDecided]);

  // Dots appearing at the bottom are followed like a message; above the fold they are not
  // news, so they neither scroll nor count
  useEffect(() => {
    if (typingCount > 0 && isAtBottomReference.current) {
      messagesEndReference.current?.scrollIntoView({ behavior: 'instant' });
    }
  }, [typingCount]);

  // The list changes its height without a scroll when the text input grows, the keyboard appears,
  // or a photo without a known size arrives. At the bottom it stays there; elsewhere the message
  // at the top of the view stays where it is, which not every browser does on its own. A list
  // that was scrolled meanwhile, by the browser or by the effects above, is in place already.
  // A callback, because the list is only there once the chat has loaded.
  const scrollContainerReference = useCallback((container: HTMLDivElement): (() => void) => {
    containerReference.current = container;
    const resizeObserver = new ResizeObserver(() => {
      if (isAtBottomReference.current) {
        messagesEndReference.current?.scrollIntoView({ behavior: 'instant' });
      } else {
        const position = readingPositionReference.current;
        if (position?.row.isConnected === true && position.scrollTop === container.scrollTop) {
          const moved = position.row.getBoundingClientRect().top - position.top;
          if (moved !== 0) container.scrollTop += moved;
        }
      }
      readingPositionReference.current = readPosition(container);
    });

    resizeObserver.observe(container);
    for (const child of container.children) resizeObserver.observe(child);
    return (): void => {
      resizeObserver.disconnect();
      containerReference.current = null;
    };
  }, []);

  return {
    scrollContainerReference,
    messagesEndReference,
    handleScroll,
    isAtBottom,
    unseenCount,
    scrollToBottom,
  };
};
