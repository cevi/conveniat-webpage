import type { ChatMessage } from '@/features/chat/api/types';
import { formatMessageContent } from '@/features/chat/components/chat-view/message/utils/format-message-content';
import { formatMessageTimeOnlyRaw } from '@/features/chat/hooks/use-format-date';
import { splitDisplayName } from '@/features/chat/utils/split-display-name';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { i18nConfig, type Locale, type StaticTranslationString } from '@/types/types';
import { AlertCircle, Clock } from 'lucide-react';
import type React from 'react';

/** What `createNewChat` stores as the first message, in the creator's language. */
const NEW_CHAT_TEXTS = new Set(['Neuer Chat erstellt', 'New Chat created', 'Nouveau chat créé']);

const createdByYouText = (isGroup: boolean, locale: Locale): string => {
  if (locale === 'de') return isGroup ? 'Du hast die Gruppe erstellt' : 'Du hast den Chat erstellt';
  if (locale === 'fr') return isGroup ? 'Tu as créé le groupe' : 'Tu as créé le chat';
  return isGroup ? 'You created the group' : 'You created the chat';
};

const pendingCreationText: StaticTranslationString = {
  de: 'Wird erstellt, sobald du wieder online bist',
  en: 'Will be created once you are back online',
  fr: 'Sera créé dès que tu seras de nouveau en ligne',
};

const failedCreationText: StaticTranslationString = {
  de: 'Der Chat konnte nicht erstellt werden.',
  en: 'The chat could not be created.',
  fr: 'Le chat n’a pas pu être créé.',
};

const createdByText = (name: string, isGroup: boolean, locale: Locale): string => {
  if (locale === 'de')
    return isGroup ? `${name} hat die Gruppe erstellt` : `${name} hat den Chat erstellt`;
  if (locale === 'fr') return isGroup ? `${name} a créé le groupe` : `${name} a créé le chat`;
  return isGroup ? `${name} created the group` : `${name} created the chat`;
};

/**
 * Renders a system message in the chat: a quiet centred line with its time.
 *
 * The first message of a chat only says that it was created; the chat's owner, who created
 * it unless they left and handed it over, says by whom.
 */
export const SystemMessage: React.FC<{
  message: ChatMessage;
  /** the owner of the chat, see above; missing when nobody owns it any more */
  creator?: { id: string; name: string } | undefined;
  currentUserId?: string | undefined;
  isGroup?: boolean;
}> = ({ message, creator, currentUserId, isGroup = false }) => {
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const payload = message.messagePayload;
  // stored as a string in the creator's language; a chat created here starts with all three
  const isCreation =
    (typeof payload === 'string' && NEW_CHAT_TEXTS.has(payload)) ||
    (typeof payload === 'object' &&
      !Array.isArray(payload) &&
      typeof payload['de'] === 'string' &&
      NEW_CHAT_TEXTS.has(payload['de']));

  let content: React.ReactNode = formatMessageContent(message.messagePayload, locale);
  if (isCreation && creator !== undefined) {
    content =
      creator.id === currentUserId
        ? createdByYouText(isGroup, locale)
        : createdByText(splitDisplayName(creator.name).primary, isGroup, locale);
  }

  return (
    <div
      id={`message-${message.id}`}
      className="flex flex-col items-center justify-center gap-1 px-4 py-1 text-[13px] text-green-700"
    >
      <span className="text-center text-balance" style={{ whiteSpace: 'pre-wrap' }}>
        {content}
        <span className="tabular-nums">
          {' · '}
          {formatMessageTimeOnlyRaw(message.createdAt, locale)}
        </span>
      </span>
      {/* the chat was created without signal; the outbox creates it on the server later */}
      {isCreation && message.isPendingOffline === true && (
        <span className="flex items-center gap-1.5 text-center">
          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {pendingCreationText[locale]}
        </span>
      )}
      {/* the server refused the queued creation for good, so the clock above would wait forever */}
      {isCreation && message.sendFailed === true && (
        <span role="alert" className="text-danger-text flex items-center gap-1.5 text-center">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {failedCreationText[locale]}
        </span>
      )}
    </div>
  );
};
