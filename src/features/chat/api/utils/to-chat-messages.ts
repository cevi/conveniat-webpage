import type { ForumUser } from '@/features/chat/api/forum/forum-moderator';
import type { ChatMessage } from '@/features/chat/api/types';
import { findDeletedQuotedMessageIds } from '@/features/chat/api/utils/deleted-messages';
import { getStatusFromMessageEvents } from '@/features/chat/api/utils/get-status-from-message-events';
import { findThreadSummaries } from '@/features/chat/api/utils/thread-summaries';
import { type MessageRow, toChatMessage } from '@/features/chat/api/utils/to-chat-message';
import { findTopicAdminIds } from '@/features/chat/api/utils/topic-admins';
import { ChatType, MessageEventType } from '@/lib/prisma/enums';
import type { Locale, PrismaClientOrTransaction } from '@/types/types';

/** A message row a page reads, with the events its status reads from. */
export type ChatMessageRow = MessageRow & { messageEvents: { type: MessageEventType }[] };

/** The fields of a chat the mapping of its messages reads. */
export interface ChatForMessageMapping {
  uuid: string;
  type: ChatType;
  adminReadAt: Date | null;
  forumTopicId: string | null;
}

/**
 * One page of messages as the members of `chat` see them: the deleted quotes the page carries,
 * the thread summaries and the Kernteam badges, and in a forum what the moderators hid or
 * deleted. `getChatMessages` and `getMessagesAfter` map their rows through here, so a message
 * appended after a delivery gap reads like the one a page was loaded with, see #2794.
 *
 * The forum modules load only when the chat is one of theirs, as they read the piket schedule
 * and Payload.
 */
export const toChatMessages = async (
  prisma: PrismaClientOrTransaction,
  user: ForumUser,
  locale: Locale,
  chat: ChatForMessageMapping,
  messages: ChatMessageRow[],
): Promise<ChatMessage[]> => {
  const [deletedQuotedIds, threads, topicAdminIds] = await Promise.all([
    findDeletedQuotedMessageIds(
      prisma,
      messages.map((message) => message.contentVersions[0]?.payload),
    ),
    findThreadSummaries(
      prisma,
      messages.map((message) => message.uuid),
    ),
    findTopicAdminIds(
      prisma,
      chat,
      messages.map((message) => message.senderId),
    ),
  ]);

  // the function behind each of their badges; loaded only then, as it reads Payload
  const kernteamLabels =
    topicAdminIds.size === 0
      ? undefined
      : await import('@/features/chat/api/forum/forum-kernteam-labels').then(
          ({ findKernteamLabelsOfTopic }) =>
            findKernteamLabelsOfTopic(
              prisma,
              // a conversation's Kernteam is its topic's
              chat.forumTopicId ?? chat.uuid,
              topicAdminIds,
              locale,
            ),
        );

  // hidden and deleted comments of a forum thread: their placeholders, and their content
  // only for their writer and the moderators
  const forumRemovals =
    chat.type === ChatType.FORUM || chat.type === ChatType.FORUM_CONVERSATION
      ? await import('@/features/chat/api/forum/forum-visibility').then(
          ({ describeForumRemovals }) => describeForumRemovals(prisma, user, chat.uuid, messages),
        )
      : undefined;

  return messages.map((message) => {
    const isReadByAdmin = chat.adminReadAt !== null && message.createdAt <= chat.adminReadAt;
    return toChatMessage(message, {
      status: isReadByAdmin
        ? MessageEventType.READ
        : getStatusFromMessageEvents(message.messageEvents),
      deletedQuotedIds,
      threads,
      topicAdminIds,
      ...(kernteamLabels === undefined ? {} : { kernteamLabels }),
      ...(forumRemovals === undefined
        ? {}
        : {
            forumRemovals: forumRemovals.removals,
            hiddenIds: forumRemovals.hidden,
            forumFlags: forumRemovals.flags,
          }),
    });
  });
};
