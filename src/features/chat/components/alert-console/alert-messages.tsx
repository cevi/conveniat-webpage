'use client';

import type { ChatMessage } from '@/features/chat/api/types';
import {
  AlertLogLine,
  isLogMessage,
} from '@/features/chat/components/alert-console/alert-log-line';
import { DayLabel } from '@/features/chat/components/chat-view/day-label';
import { MessageComponent } from '@/features/chat/components/chat-view/message';
import { groupMessagesByDay } from '@/features/chat/utils/message-grouping';
import { ChatType } from '@/lib/prisma/enums';
import type { Locale } from '@/types/types';
import type React from 'react';

/** A message while the chat loads, as the Chat screen's skeleton has them. */
const MessageSkeleton: React.FC<{ isOwn?: boolean }> = ({ isOwn = false }) => (
  <div className={isOwn ? 'flex justify-end' : 'flex'} aria-hidden="true">
    <div className="bg-quiet h-12 w-3/5 animate-pulse rounded-2xl" />
  </div>
);

/**
 * The messages of one alert, the newest at the bottom, with what the app did in it as single
 * lines between them. `opening` is what the chat starts with, under its first day.
 */
export const AlertMessages: React.FC<{
  messages: ChatMessage[];
  currentUserId: string | undefined;
  loading: boolean;
  locale: Locale;
  opening: React.ReactNode;
}> = ({ messages, currentUserId, loading, locale, opening }) => {
  if (loading && messages.length === 0) {
    return (
      <div className="bg-page flex min-h-0 flex-1 flex-col justify-end gap-3 px-4 py-4">
        <MessageSkeleton />
        <MessageSkeleton isOwn />
        <MessageSkeleton />
      </div>
    );
  }

  const days = groupMessagesByDay(messages);
  return (
    // reversed, so the newest message stays in sight when the chat changes its size or grows
    <div className="bg-page flex min-h-0 flex-1 flex-col-reverse overflow-x-hidden overflow-y-auto overscroll-contain">
      <div className="mb-auto px-2 pb-4">
        {days.map((day, dayIndex) => (
          <section key={day.dayKey}>
            <DayLabel date={day.date} locale={locale} />
            {dayIndex === 0 && opening}
            {day.messages.map(({ message, isFirstInGroup, isLastInGroup }) => (
              <div key={message.id} className={isFirstInGroup ? 'mt-3' : 'mt-0.5'}>
                {isLogMessage(message) ? (
                  <AlertLogLine message={message} locale={locale} />
                ) : (
                  <MessageComponent
                    message={message}
                    isCurrentUser={message.senderId === currentUserId}
                    chatType={ChatType.EMERGENCY}
                    isFirstInGroup={isFirstInGroup}
                    isLastInGroup={isLastInGroup}
                    locale={locale}
                  />
                )}
              </div>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
};
