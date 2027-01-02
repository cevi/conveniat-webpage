import type { ChatMessage } from '@/features/chat/api/types';
import { isMessageDeleted } from '@/features/chat/utils/message-deletion';
import { ChatCapability, ChatType, MessageType } from '@/lib/prisma/enums';
import { SLOW_QUERY_CONTEXT, useTRPC } from '@/trpc/client';
import type { Locale } from '@/types/types';
import { useQuery } from '@tanstack/react-query';

interface TranslationScope {
  isCurrentUser: boolean;
  chatType: string;
  /** Of the chat; undefined while it loads, and for an alert the reader is not a member of. */
  capabilities: string[] | undefined;
  locale: Locale;
}

/**
 * What a message says in the language of the reader's app, in a chat with automatic translation.
 * Undefined while it loads, when it fails and when there is nothing to translate: the message
 * itself is there either way. Once read it is kept, so it is there without a connection too.
 */
export const useMessageTranslation = (
  message: ChatMessage,
  { isCurrentUser, chatType, capabilities, locale }: TranslationScope,
): string | undefined => {
  const trpc = useTRPC();
  // whoever reads an alert without being a member of it has no details of the chat, and the
  // server knows whether it is translated
  const isTranslated =
    capabilities?.includes(ChatCapability.LIVE_TRANSLATION) ?? chatType === ChatType.EMERGENCY;
  const isEnabled =
    isTranslated &&
    !isCurrentUser &&
    message.type === MessageType.TEXT_MSG &&
    !isMessageDeleted(message);

  const editedAt: unknown = message.editedAt;
  const { data } = useQuery(
    trpc.chat.getMessageTranslation.queryOptions(
      {
        messageId: message.id,
        locale,
        // another text is another translation
        ...(editedAt instanceof Date ? { editedAt } : {}),
      },
      {
        enabled: isEnabled,
        // the translation of a text stays the same, but an admin can switch it on later
        staleTime: ({ state }) => (state.data?.isOff === true ? 0 : Number.POSITIVE_INFINITY),
        trpc: { context: SLOW_QUERY_CONTEXT },
      },
    ),
  );
  return isEnabled ? data?.text : undefined;
};
