'use client';

import { Button } from '@/components/ui/buttons/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ChatListItem } from '@/features/chat/components/chat-overview-view/chat-list-item';
import { ChatPreview } from '@/features/chat/components/chat-overview-view/chat-preview';
import { chatListBleedClassName } from '@/features/chat/components/chat-overview-view/contact-row';
import { SwipeToHideChat } from '@/features/chat/components/chat-overview-view/swipe-to-hide-chat';
import type { ChatWithMessagePreview } from '@/features/chat/types/api-dto-types';
import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { ArrowLeft, EyeOff } from 'lucide-react';
import type React from 'react';

/** The title of the view, and of the row in the chat list that leads to it. */
export const hiddenChatsText: StaticTranslationString = {
  de: 'Ausgeblendete Chats',
  en: 'Hidden chats',
  fr: 'Chats masqués',
};

const backText: StaticTranslationString = {
  de: 'Zurück zu allen Chats',
  en: 'Back to all chats',
  fr: 'Retour à tous les chats',
};

const ruleText: StaticTranslationString = {
  de: 'Bei neuen Nachrichten erscheinen Chats wieder in deiner Liste, ausser sie sind stummgeschaltet.',
  en: 'Chats return to your list on new messages, unless they are muted.',
  fr: 'Les chats réapparaissent dans ta liste lors de nouveaux messages, sauf s’ils sont en sourdine.',
};

const noHiddenChatsText: StaticTranslationString = {
  de: 'Keine ausgeblendeten Chats',
  en: 'No hidden chats',
  fr: 'Aucun chat masqué',
};

const showAllText: StaticTranslationString = {
  de: 'Alle Chats zeigen',
  en: 'Show all chats',
  fr: 'Afficher tous les chats',
};

/**
 * The view takes the list's place without a navigation, so it starts at its top and takes over
 * the focus from the row that opened it. Runs once, as the reference never changes.
 */
const startAtBackButton = (button: HTMLButtonElement | null): void => {
  button?.focus();
};

/**
 * The chats the user hid, in the place of the chat list: what brings them back, and each with the
 * swipe and the actions to do so by hand.
 */
export const HiddenChatsView: React.FC<{
  chats: ChatWithMessagePreview[];
  onBack: () => void;
  onOpenActions: (chat: ChatWithMessagePreview, row: HTMLElement | null) => void;
  /** the element that tells a screen reader how to reach a chat's actions */
  actionsHintId: string;
  /** the chat open beside the list, on a desktop */
  openChatId: string | undefined;
  locale: Locale;
}> = ({ chats, onBack, onOpenActions, actionsHintId, openChatId, locale }) => (
  <section aria-label={hiddenChatsText[locale]} className={cn(chatListBleedClassName, '-mt-4')}>
    <div className="border-line flex h-[60px] items-center gap-1 border-b bg-white pr-2 pl-1">
      <button
        ref={startAtBackButton}
        type="button"
        onClick={onBack}
        aria-label={backText[locale]}
        // clear of the app's header, which stays over the page, when the focus scrolls it in sight
        className="focus-visible:focus-surface hover:bg-quiet flex h-11 w-11 shrink-0 cursor-pointer scroll-mt-[calc(var(--app-content-top)+0.5rem)] items-center justify-center rounded-full text-green-900 xl:scroll-mt-2"
      >
        <ArrowLeft className="h-[22px] w-[22px]" aria-hidden="true" />
      </button>
      <h2 className="font-heading text-heading min-w-0 flex-1 truncate pl-1 text-[17px] font-bold">
        {hiddenChatsText[locale]}
      </h2>
    </div>

    {chats.length === 0 ? (
      <EmptyState
        icon={EyeOff}
        title={noHiddenChatsText[locale]}
        action={
          <Button variant="quiet" size="touch" onClick={onBack}>
            {showAllText[locale]}
          </Button>
        }
      />
    ) : (
      <>
        <p className="bg-page border-line border-b px-4 py-2.5 text-[13px] text-green-500">
          {ruleText[locale]}
        </p>
        <ul className="border-line border-b bg-white">
          {chats.map((chat) => (
            <ChatListItem key={chat.id}>
              <SwipeToHideChat chat={chat} mode="unhide">
                <ChatPreview
                  chat={chat}
                  onOpenActions={onOpenActions}
                  actionsHintId={actionsHintId}
                  isSelected={chat.id === openChatId}
                />
              </SwipeToHideChat>
            </ChatListItem>
          ))}
        </ul>
      </>
    )}
  </section>
);
