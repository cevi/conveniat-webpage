'use client';

import type { HideChatWithUndo } from '@/features/chat/hooks/use-hide-chat-with-undo';
import { useHideChatWithUndo } from '@/features/chat/hooks/use-hide-chat-with-undo';
import type React from 'react';
import { createContext, useContext } from 'react';

const HideChatContext = createContext<HideChatWithUndo | undefined>(undefined);

/**
 * Hides chats for every screen under the chat layout, so that a chat hidden from its details or
 * its composer lands on the list, which offers the undo.
 */
export const HideChatProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <HideChatContext value={useHideChatWithUndo()}>{children}</HideChatContext>
);

/** Hiding with a moment to undo, or nothing outside the chat layout, as on a forum post. */
export const useOptionalHideChatContext = (): HideChatWithUndo | undefined =>
  useContext(HideChatContext);

/** Hiding with a moment to undo, see {@link useHideChatWithUndo}. */
export const useHideChatContext = (): HideChatWithUndo => {
  const context = useOptionalHideChatContext();
  if (context === undefined) throw new Error('useHideChatContext needs a HideChatProvider');
  return context;
};
