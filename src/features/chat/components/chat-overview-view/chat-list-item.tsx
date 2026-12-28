import type React from 'react';

/**
 * An entry of the chat list. The line between rows starts at the text, as the avatar marks each
 * row. It sits in a pixel of its own below the row, so what a swipe uncovers ends at the same
 * height left and right of where the line starts.
 */
export const ChatListItem: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <li className="after:bg-line relative pb-px after:absolute after:right-0 after:bottom-0 after:left-[72px] after:h-px last:pb-0 last:after:hidden">
    {children}
  </li>
);
