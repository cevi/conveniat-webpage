import { filterForumPostAudience } from '@/features/chat/api/forum/forum-visibility';
import { getActivePiketMembers } from '@/features/chat/api/utils/piket-service';
import prisma from '@/lib/db/prisma';
import { forumPostPath } from '@/lib/forum-shared';
import { ChatMembershipPermission, ChatType, PushNotificationKind } from '@/lib/prisma/enums';
import type { PushOffSwitch } from '@/lib/push-switches';
import { sendNotification } from '@/lib/push/send-notification';
import { createLogger } from '@/utils/server-logger';

const logger = createLogger('forum:push');

/**
 * Who hears about what in the forum. Everything here runs after the commit, on the pool, and
 * never throws: the change is stored, only its push may be lost. Muting a topic silences all of
 * it, piket duty included, because `sendNotification` drops whoever muted the chat. The switch
 * "Forum" in Einstellungen silences only what someone follows, never what they are on duty for,
 * see `findDutyIds`.
 *
 * | event                      | recipients                                   |
 * | -------------------------- | -------------------------------------------- |
 * | post by a member           | topic subscribers, piket on duty             |
 * | post by the topic's admins | the topic's whole audience                   |
 * | comment                    | subscribers of the post, piket on duty       |
 * | status change, assignment  | subscribers of the post                      |
 * | private conversation       | its Kernteam, piket on duty                  |
 * | flag                       | the topic's admins, piket on duty            |
 *
 * Subscribers of a post that is hidden or waits for approval only hear about it while they may
 * still see it, see `filterForumPostAudience`.
 */

const activePiketIds = async (): Promise<string[]> => {
  const members = await getActivePiketMembers(ChatType.FORUM).catch((error: unknown) => {
    logger.error('Failed to read the forum piket on duty', { error });
    return [];
  });
  return members.map((member) => member.id);
};

const without = (ids: Iterable<string>, excluded: string): string[] =>
  [...new Set(ids)].filter((id) => id !== excluded);

/**
 * Who looks after a post, so its pushes are work and not news to them: the topic's Kernteam, the
 * piket on duty, and whoever the post was forwarded to or who took it.
 */
const findDutyIds = async (
  chatId: string,
  postId: string,
  piketIds: string[],
): Promise<Set<string>> => {
  const [admins, assignments] = await Promise.all([
    prisma.chatMembership.findMany({
      where: {
        chatId,
        chatPermission: { in: [ChatMembershipPermission.OWNER, ChatMembershipPermission.ADMIN] },
      },
      select: { userId: true },
    }),
    prisma.forumPostAssignment.findMany({
      where: { messageId: postId, endedAt: null },
      select: { assigneeId: true },
    }),
  ]);
  return new Set([
    ...piketIds,
    ...admins.map((membership) => membership.userId),
    ...assignments.map((assignment) => assignment.assigneeId),
  ]);
};

interface ForumPush {
  chatId: string;
  postId: string;
  /** the comment or post the push is about, so a client that has it already drops the push */
  messageId?: string;
  title: string;
  text: string;
  senderName?: string;
  kind: PushNotificationKind;
  offSwitch: PushOffSwitch;
  recipientIds: string[];
}

const send = async (push: ForumPush): Promise<void> => {
  logger.debug('Forum push fan-out', {
    'chat.id': push.chatId,
    'forum.post.id': push.postId,
    'push.kind': push.kind,
    'push.recipient.count': push.recipientIds.length,
  });
  if (push.recipientIds.length === 0) return;
  await sendNotification(push.text, push.recipientIds, push.chatId, push.messageId, {
    kind: push.kind,
    offSwitch: push.offSwitch,
    chatName: push.title,
    ...(push.senderName === undefined ? {} : { senderName: push.senderName }),
    path: forumPostPath(push.postId),
  });
};

/** A push to people who follow a post, of whom those on duty get it whatever they switched off. */
const sendToFollowers = async (
  push: Omit<ForumPush, 'kind' | 'offSwitch'>,
  piketIds: string[],
): Promise<void> => {
  const duty = await findDutyIds(push.chatId, push.postId, piketIds);
  await send({
    ...push,
    kind: PushNotificationKind.CHAT,
    offSwitch: 'none',
    recipientIds: push.recipientIds.filter((id) => duty.has(id)),
  });
  await send({
    ...push,
    kind: PushNotificationKind.CHAT,
    offSwitch: 'forum',
    recipientIds: push.recipientIds.filter((id) => !duty.has(id)),
  });
};

const settle = (promise: Promise<void>, context: Record<string, string>): void => {
  promise.catch((error: unknown) => {
    logger.error('Failed to send a forum push', { error, ...context });
  });
};

/** A new post: to the whole audience when the topic's admins wrote it, else to who follows. */
export const pushNewForumPost = (post: {
  chatId: string;
  postId: string;
  title: string;
  text: string;
  topicName: string;
  senderId: string;
  senderName: string;
  byTopicAdmin: boolean;
}): void => {
  const run = async (): Promise<void> => {
    if (post.byTopicAdmin) {
      const audience = await prisma.chatMembership.findMany({
        where: { chatId: post.chatId, hasDeleted: false, userId: { not: post.senderId } },
        select: { userId: true },
      });
      await send({
        chatId: post.chatId,
        postId: post.postId,
        messageId: post.postId,
        title: `${post.topicName}: ${post.title}`,
        text: post.text,
        senderName: post.senderName,
        kind: PushNotificationKind.ANNOUNCEMENT,
        offSwitch: 'forum',
        recipientIds: audience.map((membership) => membership.userId),
      });
      return;
    }

    const [subscribers, piketIds] = await Promise.all([
      prisma.chatMembership.findMany({
        where: { chatId: post.chatId, subscribedAt: { not: null }, hasDeleted: false },
        select: { userId: true },
      }),
      activePiketIds(),
    ]);
    const piket = new Set(without(piketIds, post.senderId));
    // the piket hears it as a report, on the support channel; the others as a forum post
    await send({
      chatId: post.chatId,
      postId: post.postId,
      messageId: post.postId,
      title: `${post.topicName}: ${post.title}`,
      text: post.text,
      senderName: post.senderName,
      kind: PushNotificationKind.SUPPORT,
      offSwitch: 'none',
      recipientIds: [...piket],
    });
    await sendToFollowers(
      {
        chatId: post.chatId,
        postId: post.postId,
        messageId: post.postId,
        title: `${post.topicName}: ${post.title}`,
        text: post.text,
        senderName: post.senderName,
        recipientIds: without(
          subscribers.map((membership) => membership.userId),
          post.senderId,
        ).filter((id) => !piket.has(id)),
      },
      piketIds,
    );
  };
  settle(run(), { 'chat.id': post.chatId, 'forum.post.id': post.postId });
};

/**
 * A post only its moderators see, the topic's Kernteam and the piket on duty: one waiting for
 * approval, whose other pushes wait for it (see `approveForumPost`), or a private report.
 */
export const pushForumModerators = (post: {
  chatId: string;
  postId: string;
  title: string;
  /** in the author's language, like every push */
  text: string;
  topicName: string;
  senderId: string;
  senderName: string;
}): void => {
  const run = async (): Promise<void> => {
    const [admins, piketIds] = await Promise.all([
      prisma.chatMembership.findMany({
        where: { chatId: post.chatId, chatPermission: { in: ['OWNER', 'ADMIN'] } },
        select: { userId: true },
      }),
      activePiketIds(),
    ]);
    await send({
      chatId: post.chatId,
      postId: post.postId,
      title: post.topicName,
      text: post.text,
      senderName: post.senderName,
      kind: PushNotificationKind.SUPPORT,
      offSwitch: 'none',
      recipientIds: without(
        [...admins.map((membership) => membership.userId), ...piketIds],
        post.senderId,
      ),
    });
  };
  settle(run(), { 'chat.id': post.chatId, 'forum.post.id': post.postId });
};

/**
 * Something happened in a post's thread: a comment, a status change, an assignment. Goes to the
 * post's subscribers, and for a comment to the piket on duty as well.
 */
export const pushForumThread = (event: {
  chatId: string;
  postId: string;
  messageId?: string;
  postTitle: string;
  text: string;
  actorId: string;
  senderName?: string;
  includePiket: boolean;
}): void => {
  const run = async (): Promise<void> => {
    const [subscriptions, piketIds] = await Promise.all([
      // a subscriber who has since left the topic or the conversation reads it no more, and one
      // who still has the conversation hidden wants to hear nothing of it
      prisma.threadSubscription.findMany({
        where: {
          messageId: event.postId,
          user: { chatMemberships: { some: { chatId: event.chatId, hasDeleted: false } } },
        },
        select: { userId: true },
      }),
      activePiketIds(),
    ]);
    // a subscriber from before the post was hidden no longer sees it
    const subscribers = await filterForumPostAudience(
      prisma,
      event.postId,
      subscriptions.map((subscription) => subscription.userId),
    );
    await sendToFollowers(
      {
        chatId: event.chatId,
        postId: event.postId,
        ...(event.messageId === undefined ? {} : { messageId: event.messageId }),
        title: event.postTitle,
        text: event.text,
        ...(event.senderName === undefined ? {} : { senderName: event.senderName }),
        recipientIds: without(
          [...subscribers, ...(event.includePiket ? piketIds : [])],
          event.actorId,
        ),
      },
      piketIds,
    );
  };
  settle(run(), { 'chat.id': event.chatId, 'forum.post.id': event.postId });
};

/**
 * A push to one person: the helper a post was forwarded to or taken back from, or the author of
 * a post or comment a moderator hid, restored or moved.
 */
export const pushForumPerson = (event: {
  chatId: string;
  postId: string;
  postTitle: string;
  text: string;
  recipientId: string;
  /** they are asked to do something, or no longer have to, so "Forum" does not silence it */
  isDuty: boolean;
}): void => {
  settle(
    send({
      chatId: event.chatId,
      postId: event.postId,
      title: event.postTitle,
      text: event.text,
      kind: PushNotificationKind.CHAT,
      offSwitch: event.isDuty ? 'none' : 'forum',
      recipientIds: [event.recipientId],
    }),
    { 'chat.id': event.chatId, 'forum.post.id': event.postId },
  );
};
