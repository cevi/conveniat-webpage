'use client';

import { ListRow } from '@/components/ui/list-row';
import { useChatId } from '@/features/chat/context/chat-id-context';
import { useHideChatContext } from '@/features/chat/context/hide-chat-context';
import { useChatDetail } from '@/features/chat/hooks/use-chats';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { Eye, EyeOff } from 'lucide-react';
import type React from 'react';

const hideText: StaticTranslationString = {
  de: 'Chat ausblenden',
  en: 'Hide chat',
  fr: 'Masquer le chat',
};

const hideDetailText: StaticTranslationString = {
  de: 'Nur für dich. Du kannst ihn jederzeit wieder einblenden.',
  en: 'Only for you. You can unhide it at any time.',
  fr: 'Uniquement pour toi. Tu peux le réafficher à tout moment.',
};

const unhideText: StaticTranslationString = {
  de: 'Chat einblenden',
  en: 'Unhide chat',
  fr: 'Réafficher le chat',
};

const unhideDetailText: StaticTranslationString = {
  de: 'Erscheint wieder in deiner Chat-Liste.',
  en: 'Appears in your chat list again.',
  fr: 'Réapparaît dans ta liste de chats.',
};

/**
 * Takes the chat out of the user's own list, which then shows with the way to undo it, or puts a
 * hidden one back. Neutral, as nobody else notices and nothing is lost.
 */
export const HideChat: React.FC = () => {
  const chatId = useChatId();
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const { data: chatDetails } = useChatDetail(chatId);
  const { hideChat, unhideChat } = useHideChatContext();

  // missing in details cached before chats could be hidden
  const isHidden = chatDetails?.isHidden === true;
  const Icon = isHidden ? Eye : EyeOff;

  return (
    <ListRow onClick={() => (isHidden ? unhideChat(chatId) : hideChat(chatId))}>
      <Icon className="h-5 w-5 shrink-0 text-green-700" aria-hidden="true" />
      <span className="min-w-0">
        <span className="block text-[15px] font-semibold text-green-900">
          {(isHidden ? unhideText : hideText)[locale]}
        </span>
        <span className="block text-[13px] text-green-700">
          {(isHidden ? unhideDetailText : hideDetailText)[locale]}
        </span>
      </span>
    </ListRow>
  );
};
