import type { ChatMessage } from '@/features/chat/api/types';
import { AlertLogLine, isLogMessage } from '@/features/chat/components/admin/alert-log-line';
import { MessageComponent } from '@/features/chat/components/chat-view/message';
import type { ChatType } from '@/lib/prisma/enums';
import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { Loader2 } from 'lucide-react';
import type React from 'react';
import { useEffect, useRef } from 'react';

interface ChatManagementMessagesProperties {
  messages: ChatMessage[];
  currentUserId: string | undefined;
  loading: boolean;
  locale: Locale;
  chatType: ChatType;
  /** What the chat starts with, under its first date. */
  opening: React.ReactNode;
}

const loadingMessagesText: StaticTranslationString = {
  de: 'Nachrichten werden geladen...',
  en: 'Loading messages...',
  fr: 'Chargement des messages...',
};

const todayText: StaticTranslationString = {
  de: 'Heute',
  en: 'Today',
  fr: "Aujourd'hui",
};

export const ChatManagementMessages: React.FC<ChatManagementMessagesProperties> = ({
  messages,
  currentUserId,
  loading,
  locale,
  chatType,
  opening,
}) => {
  const messagesEndReference = useRef<HTMLDivElement>(null);

  // Group messages by date
  const messagesByDate: { [date: string]: ChatMessage[] } = {};
  for (const message of messages) {
    const date = new Date(message.createdAt).toLocaleDateString();
    messagesByDate[date] ??= [];
    messagesByDate[date].push(message);
  }

  useEffect(() => {
    messagesEndReference.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  if (loading && messages.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 text-(--theme-elevation-600)">
        <Loader2 className="animate-spin" />
        <div className="text-[14px]">{loadingMessagesText[locale]}</div>
      </div>
    );
  }

  return (
    // reversed, so that the newest message stays in view when the chat changes its size
    <div className="admin-chat-log flex min-h-0 flex-1 flex-col-reverse overflow-y-auto px-[12px] py-[14px]">
      <div className="mb-auto">
        {Object.entries(messagesByDate).map(([date, messagesForDate], dateIndex) => (
          <div key={date}>
            <div className="mb-[8px] px-[8px]">
              <div className="text-[13px] font-semibold text-(--theme-elevation-600)">
                {date === new Date().toLocaleDateString() ? todayText[locale] : date}
              </div>
            </div>
            {dateIndex === 0 && opening}
            <div className="mb-[20px]">
              {messagesForDate.map((message, index) => {
                const previousMessage = index > 0 ? messagesForDate[index - 1] : undefined;
                const isWithin5Min = previousMessage
                  ? new Date(message.createdAt).getTime() -
                      new Date(previousMessage.createdAt).getTime() <
                    5 * 60 * 1000
                  : false;

                // Check if the message is from the currently logged-in admin user
                const isCurrentUser = message.senderId === currentUserId;

                return (
                  <div key={message.id} className={cn(isWithin5Min ? 'mt-[6px]' : 'mt-[16px]')}>
                    {isLogMessage(message) ? (
                      <div className="px-[8px]">
                        <AlertLogLine message={message} locale={locale} />
                      </div>
                    ) : (
                      <MessageComponent
                        message={message}
                        isCurrentUser={isCurrentUser}
                        chatType={chatType}
                        locale={locale}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
        <div ref={messagesEndReference} />
      </div>
    </div>
  );
};
