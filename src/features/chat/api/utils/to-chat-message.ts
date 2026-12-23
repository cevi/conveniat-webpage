import type { ChatMessage } from '@/features/chat/api/types';
import { visiblePayloadOf, withoutDeletedQuote } from '@/features/chat/api/utils/deleted-messages';
import { type MessageSender, senderFieldsOf } from '@/features/chat/api/utils/sender-fields';
import type { MessageThread } from '@/features/chat/api/utils/thread-summaries';
import type { ForumOpenFlags, ForumRemovalInfo } from '@/lib/forum-shared';
import type { MessageEventType } from '@/lib/prisma/enums';

/** A message as `getChatMessages` and `getMessage` read it, with what they include. */
export interface MessageRow {
  uuid: string;
  createdAt: Date;
  senderId: string | null;
  sender?: MessageSender | null;
  type: string;
  parentId: string | null;
  deletedAt?: Date | null;
  editedAt?: Date | null;
  contentVersions: { payload: unknown }[];
  reactions: { emoji: string; userId: string; user: { name: string } }[];
  /** Replies of others the reader has not read yet, at most one is enough. */
  replies: unknown[];
}

/**
 * The message as a member of its chat sees it. A deleted one keeps its place, its time, its
 * sender and its thread, and loses its content and its reactions. A quote of a deleted message
 * loses the snippet it carried.
 */
export const toChatMessage = (
  message: MessageRow,
  context: {
    status: MessageEventType;
    deletedQuotedIds: ReadonlySet<string>;
    threads: ReadonlyMap<string, MessageThread>;
    /** the senders who are the Kernteam of the forum topic, see `findTopicAdminIds` */
    topicAdminIds?: ReadonlySet<string>;
    /** the badge's text for each of those senders, by sender, see `findKernteamLabels` */
    kernteamLabels?: ReadonlyMap<string, string>;
    /** what forum moderators hid or deleted, see `describeForumRemovals` */
    forumRemovals?: ReadonlyMap<string, ForumRemovalInfo>;
    /** the hidden forum messages the reader does not see, see `describeForumRemovals` */
    hiddenIds?: ReadonlySet<string>;
    /** the open flags of forum messages, for their moderators, see `describeForumRemovals` */
    forumFlags?: ReadonlyMap<string, ForumOpenFlags>;
  },
): ChatMessage => {
  const isHidden = context.hiddenIds?.has(message.uuid) === true;
  const isDeleted = (message.deletedAt !== null && message.deletedAt !== undefined) || isHidden;
  const removal = context.forumRemovals?.get(message.uuid);
  const flags = context.forumFlags?.get(message.uuid);
  const { payload, quotedMessageDeleted } = isHidden
    ? { payload: {}, quotedMessageDeleted: false }
    : withoutDeletedQuote(visiblePayloadOf(message), context.deletedQuotedIds);
  const thread = context.threads.get(message.uuid);
  return {
    id: message.uuid,
    createdAt: message.createdAt,
    messagePayload: payload,
    senderId: message.senderId ?? undefined,
    ...senderFieldsOf(message.senderId, message.sender),
    ...(message.senderId !== null && context.topicAdminIds?.has(message.senderId) === true
      ? { byTopicAdmin: true, kernteamLabel: context.kernteamLabels?.get(message.senderId) }
      : {}),
    status: context.status,
    type: message.type,
    replyCount: thread?.replyCount ?? 0,
    parentId: message.parentId ?? undefined,
    hasUnreadReplies: message.replies.length > 0,
    ...(thread === undefined ? {} : { threadSummary: thread.summary }),
    ...(message.deletedAt instanceof Date ? { deletedAt: message.deletedAt } : {}),
    // hidden from this reader: it reads like a removed message, with the placeholder of a hidden one
    ...(isHidden && !(message.deletedAt instanceof Date)
      ? { deletedAt: removal?.at ?? message.createdAt }
      : {}),
    ...(quotedMessageDeleted ? { quotedMessageDeleted } : {}),
    ...(message.editedAt instanceof Date && !isHidden ? { editedAt: message.editedAt } : {}),
    ...(removal === undefined ? {} : { forumRemoval: removal }),
    ...(flags === undefined || isDeleted ? {} : { forumFlags: flags }),
    reactions: isDeleted
      ? []
      : message.reactions.map((reaction) => ({
          emoji: reaction.emoji,
          userId: reaction.userId,
          userName: reaction.user.name,
        })),
  };
};
