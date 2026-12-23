import { USER_RELEVANT_MESSAGE_EVENTS } from '@/features/chat/api/definitions';
import type { ChatMessage } from '@/features/chat/api/types';
import { findDeletedQuotedMessageIds } from '@/features/chat/api/utils/deleted-messages';
import { getStatusFromMessageEvents } from '@/features/chat/api/utils/get-status-from-message-events';
import { findThreadSummaries } from '@/features/chat/api/utils/thread-summaries';
import { toChatMessage } from '@/features/chat/api/utils/to-chat-message';
import { findTopicAdminIds } from '@/features/chat/api/utils/topic-admins';
import type { ForumOpenFlags, ForumRemovalInfo } from '@/lib/forum-shared';
import { ChatType, MessageEventType } from '@/lib/prisma/enums';
import { trpcBaseProcedure } from '@/trpc/init';
import { z } from 'zod';

/** What `describeForumRemovals` finds, without loading the forum for every chat. */
interface ForumRemovalsOfThread {
  removals: Map<string, ForumRemovalInfo>;
  hidden: Set<string>;
  flags: Map<string, ForumOpenFlags>;
}

/**
 * One message, for the root of a thread and the quote above the composer, with its sender's
 * name as the message list shows it.
 */
export const getMessage = trpcBaseProcedure
  .input(z.object({ messageId: z.string() }))
  .query(async ({ ctx, input }): Promise<ChatMessage | undefined> => {
    const { prisma } = ctx;
    // Only messages of a chat the user belongs to, as in `getChatMessages`: anything else
    // reads as a message that does not exist.
    const message = await prisma.message.findFirst({
      where: {
        uuid: input.messageId,
        chat: { chatMemberships: { some: { userId: ctx.user.uuid } } },
      },
      include: {
        chat: { select: { type: true, forumTopicId: true } },
        messageEvents: {
          where: { type: { in: USER_RELEVANT_MESSAGE_EVENTS } },
          orderBy: { uuid: 'desc' },
        },
        contentVersions: {
          orderBy: { revision: 'desc' },
          take: 1,
        },
        sender: { select: { name: true, profilePictureVersion: true } },
        reactions: {
          include: {
            user: {
              select: {
                name: true,
              },
            },
          },
        },
        replies: {
          where: {
            senderId: { not: ctx.user.uuid },
            messageEvents: {
              none: {
                type: MessageEventType.READ,
                userId: ctx.user.uuid,
              },
            },
          },
          take: 1,
        },
      },
    });

    if (!message) return;

    // a private report or a post waiting for approval, or one of its comments: only to whom
    // sees the post, see `getChatMessages`
    let forumRemovals: ForumRemovalsOfThread | undefined;
    if (message.chat.type === ChatType.FORUM || message.chat.type === ChatType.FORUM_CONVERSATION) {
      const { canSeeForumPost, describeForumRemovals, findForumPostVisibility } =
        await import('@/features/chat/api/forum/forum-visibility');
      const post = await findForumPostVisibility(prisma, message.parentId ?? message.uuid);
      if (post !== undefined && !(await canSeeForumPost(prisma, ctx.user, post))) return;
      forumRemovals = await describeForumRemovals(prisma, ctx.user, message.chatId, [message]);
    }

    const [deletedQuotedIds, threads, topicAdminIds] = await Promise.all([
      findDeletedQuotedMessageIds(prisma, [message.contentVersions[0]?.payload]),
      findThreadSummaries(prisma, [message.uuid]),
      findTopicAdminIds(prisma, { uuid: message.chatId, type: message.chat.type }, [
        message.senderId,
      ]),
    ]);

    // the function behind the badge; loaded only then, as it reads Payload
    const kernteamLabels =
      topicAdminIds.size === 0
        ? undefined
        : await import('@/features/chat/api/forum/forum-kernteam-labels').then(
            ({ findKernteamLabelsOfTopic }) =>
              findKernteamLabelsOfTopic(
                prisma,
                message.chat.forumTopicId ?? message.chatId,
                topicAdminIds,
                ctx.locale,
              ),
          );

    return toChatMessage(message, {
      status: getStatusFromMessageEvents(message.messageEvents),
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
