'use client';

import { isUnderChat } from '@/features/chat/context/chat-id-context';
import { useHideChatMutation } from '@/features/chat/hooks/use-hide-chat-mutation';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

/** how long the banner offers to bring a hidden chat back */
export const CHAT_HIDE_UNDO_MS = 5000;

export interface HideChatWithUndo {
  /** the chat hidden a moment ago, while the banner offers to undo it */
  undoableChatId: string | undefined;
  /** hides the chat, offers the undo, and leaves the chat's own screen if it is open */
  hideChat: (chatId: string) => void;
  unhideChat: (chatId: string) => void;
  undo: () => void;
  /**
   * Stops the time while the user touches, points at or focuses the undo, and gives the full
   * time again once they let go, so nobody loses the undo while reaching for it.
   */
  hold: (held: boolean) => void;
}

/**
 * Hides chats from the user's own list, with a moment to undo the last one. The server hears of
 * it at once: hiding concerns only this user, and an undo simply shows the chat again.
 */
export const useHideChatWithUndo = (): HideChatWithUndo => {
  const { mutate } = useHideChatMutation();
  const router = useRouter();
  const [undoableChatId, setUndoableChatId] = useState<string | undefined>();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const stopOffering = useCallback((): void => {
    clearTimeout(timer.current);
    setUndoableChatId(undefined);
  }, []);

  const startTimer = useCallback((): void => {
    clearTimeout(timer.current);
    timer.current = setTimeout(stopOffering, CHAT_HIDE_UNDO_MS);
  }, [stopOffering]);

  useEffect(() => (): void => clearTimeout(timer.current), []);

  const hideChat = useCallback(
    (chatId: string): void => {
      // a refused hide has nothing to undo, and its toast says so
      mutate({ chatId, hidden: true }, { onError: stopOffering });
      setUndoableChatId(chatId);
      startTimer();
      // read on the call, so a navigation does not re-render every row of the list
      if (isUnderChat(globalThis.location.pathname, chatId)) router.push('/app/chat');
    },
    [mutate, router, startTimer, stopOffering],
  );

  const unhideChat = useCallback(
    (chatId: string): void => {
      mutate({ chatId, hidden: false });
      if (chatId === undoableChatId) stopOffering();
    },
    [mutate, stopOffering, undoableChatId],
  );

  const undo = useCallback((): void => {
    if (undoableChatId !== undefined) unhideChat(undoableChatId);
  }, [undoableChatId, unhideChat]);

  const hold = useCallback(
    (held: boolean): void => {
      if (undoableChatId === undefined) return;
      if (held) clearTimeout(timer.current);
      else startTimer();
    },
    [startTimer, undoableChatId],
  );

  return { undoableChatId, hideChat, unhideChat, undo, hold };
};
