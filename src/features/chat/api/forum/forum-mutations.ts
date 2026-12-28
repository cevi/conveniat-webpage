import { assertWriteAbilities } from '@/features/chat/api/checks/assert-can-write-in-chat';
import { forumError } from '@/features/chat/api/forum/forum-errors';
import {
  type ForumModerator,
  type ForumUser,
  isFullModerator,
  recordForumAuditEvent,
  resolveForumModerator,
} from '@/features/chat/api/forum/forum-moderator';
import { markForumPostReacted, readForumPostContent } from '@/features/chat/api/forum/forum-posts';
import {
  pushForumModerators,
  pushForumPerson,
  pushForumThread,
  pushNewForumPost,
} from '@/features/chat/api/forum/forum-push';
import { findForumTopicSettings } from '@/features/chat/api/forum/forum-topic-settings';
import {
  canSeeForumPost,
  findForumPostVisibility,
} from '@/features/chat/api/forum/forum-visibility';
import { bumpChatContentChangeSeq } from '@/features/chat/api/utils/bump-chat-content-seq';
import { syncConversationKernteam } from '@/features/payload-cms/payload-cms/chat-channels/forum-kernteam';
import { getFunktionDirectory } from '@/features/payload-cms/payload-cms/utils/funktionen';
import { isImageKeyOfChat } from '@/lib/chat-images';
import { chatPubSub } from '@/lib/db/chat-pubsub';
import {
  unhideMembershipForUser,
  unhideMembershipsOnNewMessage,
} from '@/lib/db/unhide-chat-memberships';
import {
  FORUM_NOTE_MAX_LENGTH,
  FORUM_POST_KINDS,
  FORUM_POST_MAX_IMAGES,
  FORUM_POST_STATUSES,
  FORUM_TEXT_MAX_LENGTH,
  FORUM_TITLE_MAX_LENGTH,
  forumCapacityLabel,
  type ForumPostStatusValue,
  forumStatusLabel,
} from '@/lib/forum-shared';
import {
  ChatMembershipPermission,
  ChatType,
  MessageEventType,
  MessageType,
} from '@/lib/prisma/enums';
import { readFeatureFlag } from '@/lib/read-feature-flags';
import { invariantError } from '@/trpc/error-formatter';
import { trpcBaseProcedure } from '@/trpc/init';
import { databaseTransactionWrapper } from '@/trpc/middleware/database-transaction-wrapper';
import { rateLimit } from '@/trpc/middleware/rate-limit';
import type { Locale, PrismaClientOrTransaction, StaticTranslationString } from '@/types/types';
import { createLogger } from '@/utils/server-logger';
import config from '@payload-config';
import { getPayload } from 'payload';
import { z } from 'zod';

const logger = createLogger('forum:mutations');

const assignedText = (actor: string, capacity: string): StaticTranslationString => ({
  de: `Neuer Auftrag von ${actor} (${capacity})`,
  en: `New assignment from ${actor} (${capacity})`,
  fr: `Nouvelle mission de ${actor} (${capacity})`,
});

const assignmentEndedText = (actor: string): StaticTranslationString => ({
  de: `${actor} hat deinen Auftrag zurückgezogen.`,
  en: `${actor} withdrew your assignment.`,
  fr: `${actor} a retiré ta mission.`,
});

const pendingText = (title: string): StaticTranslationString => ({
  de: `Wartet auf Freigabe: ${title}`,
  en: `Waiting for approval: ${title}`,
  fr: `En attente d’approbation : ${title}`,
});

const conversationText = (title: string): StaticTranslationString => ({
  de: `Neues privates Gespräch: ${title}`,
  en: `New private conversation: ${title}`,
  fr: `Nouvelle conversation privée : ${title}`,
});

const movedText = (from: string, to: string): StaticTranslationString => ({
  de: `Von «${from}» nach «${to}» verschoben.`,
  en: `Moved from "${from}" to "${to}".`,
  fr: `Déplacé de « ${from} » vers « ${to} ».`,
});

const mergedText = (title: string): StaticTranslationString => ({
  de: `Zusammengeführt mit «${title}». Updates kommen ab jetzt von dort.`,
  en: `Merged into "${title}". Updates come from there from now on.`,
  fr: `Fusionné avec « ${title} ». Les nouvelles viendront désormais de là.`,
});

const statusPushText = (
  status: ForumPostStatusValue,
  note: string | undefined,
  locale: Locale,
): string => {
  const label = forumStatusLabel[status][locale];
  return note === undefined ? `Status: ${label}` : `Status: ${label}. ${note}`;
};

/** Moderation is cheap per call but each one may push, so a runaway client is stopped here. */
export const moderationLimit = rateLimit({
  name: 'forum.moderate',
  limit: 60,
  windowMs: 60 * 1000,
  refuse: () => forumError('TOO_MANY_REQUESTS', 'tooManyChanges'),
});

export const optionalNote = z
  .string()
  .trim()
  .max(FORUM_NOTE_MAX_LENGTH)
  .optional()
  .transform((note) => (note === '' ? undefined : note));

export interface LoadedPost {
  messageId: string;
  chatId: string;
  title: string;
  status: ForumPostStatusValue;
  statusChangedById: string | null;
  mergedIntoId: string | null;
  pinnedAt: Date | null;
  answerMessageId: string | null;
  senderId: string | null;
  topicName: string;
  /** a private conversation rather than a post of a topic */
  isConversation: boolean;
  /** the topic a private conversation belongs to; absent for a post of a topic */
  topicChatId?: string;
}

/**
 * The post a moderation call is about. A post deleted since is a reason, not an invariant: a
 * stale page or the offline outbox replays calls for it.
 */
export const loadPost = async (
  prisma: PrismaClientOrTransaction,
  postId: string,
): Promise<LoadedPost> => {
  const post = await prisma.forumPost.findUnique({
    where: { messageId: postId },
    select: {
      messageId: true,
      chatId: true,
      title: true,
      status: true,
      statusChangedById: true,
      mergedIntoId: true,
      pinnedAt: true,
      answerMessageId: true,
      chat: {
        select: {
          name: true,
          type: true,
          forumTopic: { select: { uuid: true, name: true } },
        },
      },
      message: { select: { senderId: true, deletedAt: true } },
    },
  });
  if (
    post?.message.deletedAt !== null ||
    (post.chat.type !== ChatType.FORUM && post.chat.type !== ChatType.FORUM_CONVERSATION)
  ) {
    throw forumError('NOT_FOUND', 'postGone');
  }
  return {
    messageId: post.messageId,
    chatId: post.chatId,
    title: post.title,
    status: post.status,
    statusChangedById: post.statusChangedById,
    mergedIntoId: post.mergedIntoId,
    pinnedAt: post.pinnedAt,
    answerMessageId: post.answerMessageId,
    senderId: post.message.senderId,
    // the protocol files a conversation under its topic
    topicName: post.chat.forumTopic?.name ?? post.chat.name,
    isConversation: post.chat.type === ChatType.FORUM_CONVERSATION,
    ...(post.chat.forumTopic == null ? {} : { topicChatId: post.chat.forumTopic.uuid }),
  };
};

/** Refuses anyone who may not moderate the post, in a way their client can explain. */
export const requireModerator = async (
  prisma: PrismaClientOrTransaction,
  user: ForumUser,
  post: LoadedPost,
  full: boolean,
): Promise<ForumModerator> => {
  const moderator = await resolveForumModerator(prisma, user, post.chatId, post.messageId);
  if (moderator === undefined || (full && !isFullModerator(moderator))) {
    throw forumError('FORBIDDEN', 'notAllowed');
  }
  return moderator;
};

/**
 * Ends every open assignment of a post, when it is done or withdrawn, and takes back the
 * memberships the assignments added: the helper belonged to the topic only for the task.
 */
export const endAssignments = async (
  prisma: PrismaClientOrTransaction,
  where: { messageId: string; id?: string },
  endedById: string,
): Promise<{ assigneeId: string; id: string }[]> => {
  const open = await prisma.forumPostAssignment.findMany({
    where: { ...where, endedAt: null },
    select: {
      id: true,
      assigneeId: true,
      addedMembership: true,
      post: { select: { chatId: true } },
    },
  });
  if (open.length === 0) return [];
  await prisma.forumPostAssignment.updateMany({
    where: { id: { in: open.map((assignment) => assignment.id) } },
    data: { endedAt: new Date(), endedById },
  });
  for (const assignment of open.filter((candidate) => candidate.addedMembership)) {
    const stillAssigned = await prisma.forumPostAssignment.count({
      where: {
        assigneeId: assignment.assigneeId,
        endedAt: null,
        post: { chatId: assignment.post.chatId },
      },
    });
    if (stillAssigned > 0) continue;
    await prisma.chatMembership.deleteMany({
      where: {
        userId: assignment.assigneeId,
        chatId: assignment.post.chatId,
        chatPermission: ChatMembershipPermission.MEMBER,
      },
    });
  }
  return open.map((assignment) => ({ id: assignment.id, assigneeId: assignment.assigneeId }));
};

/**
 * Makes a public post known: its pushes, and the live event for open forum pages. Right after
 * writing it, or once a moderator approved it.
 */
const announceForumPost = (post: {
  chatId: string;
  postId: string;
  title: string;
  text: string;
  rawText: string;
  images: string[];
  topicName: string;
  senderId: string;
  senderName: string;
  byTopicAdmin: boolean;
  createdAt: Date;
}): void => {
  pushNewForumPost(post);
  chatPubSub
    .publish({
      type: 'new_message',
      chatId: post.chatId,
      senderId: post.senderId,
      message: {
        id: post.postId,
        createdAt: post.createdAt,
        messagePayload: { text: post.rawText, images: post.images },
        senderId: post.senderId,
        senderName: post.senderName,
        status: MessageEventType.STORED,
        type: MessageType.TEXT_MSG,
      },
    })
    .catch((error: unknown) => {
      logger.error('Failed to publish a new forum post', {
        error,
        'chat.id': post.chatId,
        'forum.post.id': post.postId,
      });
    });
};

/**
 * Writes a post: a top-level message in the topic's chat, its `ForumPost` row, and the author's
 * subscription to it. Idempotent on `postId`, which the client picks, so the offline outbox and
 * a lost response cannot post twice. Into a private conversation opened with
 * `openForumConversation`, it writes the conversation's one post, which its Kernteam is
 * subscribed to.
 */
export const createForumPost = trpcBaseProcedure
  .input(
    z.object({
      topicId: z.uuid(),
      postId: z.uuid(),
      /**
       * a private report of the release before conversations, which the outbox may still
       * replay; refused, so it never becomes a public post
       */
      private: z.boolean().optional(),
      /** missing from the outbox of the release before kinds, whose posts were reports */
      kind: z.enum(FORUM_POST_KINDS).default('PROBLEM'),
      title: z.string().trim().min(1).max(FORUM_TITLE_MAX_LENGTH),
      text: z.string().trim().max(FORUM_TEXT_MAX_LENGTH).default(''),
      images: z.array(z.string().max(300)).max(FORUM_POST_MAX_IMAGES).default([]),
      location: z
        .object({
          longitude: z.number().min(-180).max(180),
          latitude: z.number().min(-90).max(90),
          annotationId: z.string().max(64).optional(),
        })
        .optional(),
    }),
  )
  .use(
    rateLimit({
      name: 'forum.createForumPost',
      limit: 5,
      windowMs: 10 * 60 * 1000,
      refuse: () => forumError('TOO_MANY_REQUESTS', 'tooManyPosts'),
    }),
  )
  .use(databaseTransactionWrapper)
  .mutation(async ({ ctx, input }): Promise<{ id: string; pending: boolean }> => {
    const { prisma, user } = ctx;
    if (!(await readFeatureFlag('forumEnabled'))) {
      throw forumError('FORBIDDEN', 'forumDisabled');
    }

    if (input.private === true) throw forumError('FORBIDDEN', 'conversationsUnavailable');
    const chat = await prisma.chat.findUnique({
      where: { uuid: input.topicId },
      select: {
        uuid: true,
        name: true,
        type: true,
        forumTopicId: true,
        forumTopic: { select: { name: true } },
        capabilities: true,
        status: true,
        archivedAt: true,
        chatMemberships: {
          where: { userId: user.uuid },
          select: { userId: true, chatPermission: true },
        },
      },
    });
    const membership = chat?.chatMemberships[0];
    // a topic the caller left, or the outbox replaying for a topic since removed
    if (
      (chat?.type !== ChatType.FORUM && chat?.type !== ChatType.FORUM_CONVERSATION) ||
      membership === undefined
    ) {
      throw forumError('FORBIDDEN', 'notInTopic');
    }
    const isConversation = chat.type === ChatType.FORUM_CONVERSATION;
    await assertWriteAbilities(prisma, chat.uuid, undefined, chat);

    for (const image of input.images) {
      if (!isImageKeyOfChat(image, chat.uuid)) {
        throw invariantError('BAD_REQUEST', 'A forum image must be uploaded to its topic.');
      }
    }

    // two tabs draining the same outbox: the second waits, then finds the first
    await prisma.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${input.postId}, 0))`;
    const existing = await prisma.message.findUnique({
      where: { uuid: input.postId },
      select: { senderId: true, chatId: true },
    });
    if (existing !== null) {
      if (existing.senderId !== user.uuid || existing.chatId !== chat.uuid) {
        throw invariantError('CONFLICT', 'A different message with this ID already exists.');
      }
      const stored = await prisma.forumPost.findUnique({
        where: { messageId: input.postId },
        select: { approvedAt: true },
      });
      return { id: input.postId, pending: stored?.approvedAt === null };
    }
    // a conversation holds the one post it was opened for
    if (isConversation && (await prisma.forumPost.count({ where: { chatId: chat.uuid } })) > 0) {
      throw invariantError('CONFLICT', 'A conversation holds one post.');
    }

    const message = await prisma.message.create({
      data: {
        uuid: input.postId,
        type: MessageType.TEXT_MSG,
        chatId: chat.uuid,
        senderId: user.uuid,
        contentVersions: { create: [{ payload: { text: input.text, images: input.images } }] },
        messageEvents: {
          create: [
            { type: MessageEventType.CREATED, user: { connect: { uuid: user.uuid } } },
            { type: MessageEventType.STORED },
          ],
        },
      },
    });
    const byTopicAdmin =
      membership.chatPermission === ChatMembershipPermission.OWNER ||
      membership.chatPermission === ChatMembershipPermission.ADMIN;
    // against spam, the admin panel can hold new posts of a topic back until a moderator
    // approves them; the Kernteam's own posts need no approval, and a conversation reaches only
    // the Kernteam anyway
    const topicSettings = isConversation ? undefined : await findForumTopicSettings([chat.uuid]);
    const pending = !byTopicAdmin && topicSettings?.get(chat.uuid)?.moderationRequired === true;

    await prisma.forumPost.create({
      data: {
        messageId: message.uuid,
        chatId: chat.uuid,
        title: input.title,
        body: input.text,
        // a conversation is a request to its Kernteam, followed by its status
        kind: isConversation ? 'PROBLEM' : input.kind,
        approvedAt: pending ? null : new Date(),
        // the Kernteam's own post waits for nobody in the Zentrale
        reactedAt: byTopicAdmin ? new Date() : null,
        ...(input.location === undefined
          ? {}
          : {
              longitude: input.location.longitude,
              latitude: input.location.latitude,
              annotationId: input.location.annotationId ?? null,
            }),
      },
    });
    // the Kernteam of a conversation follows its answers, unless it muted the conversation
    const followers = isConversation
      ? await prisma.chatMembership.findMany({
          where: {
            chatId: chat.uuid,
            chatPermission: ChatMembershipPermission.ADMIN,
            mutedAt: null,
          },
          select: { userId: true },
        })
      : [];
    await prisma.threadSubscription.createMany({
      data: [user.uuid, ...followers.map((follower) => follower.userId)].map((userId) => ({
        userId,
        messageId: message.uuid,
      })),
      skipDuplicates: true,
    });
    await prisma.chat.update({
      where: { uuid: chat.uuid },
      data: { lastUpdate: new Date(), ...(isConversation ? { name: input.title } : {}) },
    });

    ctx.afterTransactionCommit(() => {
      logger.info('Forum post created', {
        'chat.id': chat.uuid,
        'forum.post.id': message.uuid,
        'forum.by_topic_admin': byTopicAdmin,
        'forum.pending': pending,
        'forum.conversation': isConversation,
        'forum.kind': input.kind,
        'forum.has_location': input.location !== undefined,
      });
      const post = {
        chatId: chat.uuid,
        postId: message.uuid,
        title: input.title,
        text: input.text === '' ? input.title : input.text,
        topicName: chat.forumTopic?.name ?? chat.name,
        senderId: user.uuid,
        senderName: user.name,
      };
      if (isConversation) {
        pushForumModerators({ ...post, text: conversationText(input.title)[ctx.locale] });
        return;
      }
      if (pending) {
        pushForumModerators({ ...post, text: pendingText(input.title)[ctx.locale] });
        return;
      }
      announceForumPost({
        ...post,
        byTopicAdmin,
        createdAt: message.createdAt,
        images: input.images,
        rawText: input.text,
      });
    });

    return { id: message.uuid, pending };
  });

/**
 * Sets the status of a post: Kernteam, the piket on duty, and a helper for the one post handed
 * to them. Done ends every open assignment. A replay of one's own change answers with the post as
 * it is; a change somebody else made first is a reason, so the helper learns it was done already.
 */
export const updateForumPostStatus = trpcBaseProcedure
  .input(
    z.object({
      postId: z.uuid(),
      status: z.enum(FORUM_POST_STATUSES),
      note: optionalNote,
    }),
  )
  .use(moderationLimit)
  .use(databaseTransactionWrapper)
  .mutation(async ({ ctx, input }): Promise<{ status: ForumPostStatusValue }> => {
    const { prisma, user } = ctx;
    await prisma.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${input.postId}, 1))`;
    const post = await loadPost(prisma, input.postId);
    // a replay of the own change, which tells nothing new: a helper's own DONE ended their
    // assignment, and the offline outbox would otherwise hear it was withdrawn
    if (post.status === input.status && post.statusChangedById === user.uuid) {
      return { status: post.status };
    }
    // asked first, so the answer tells nobody without the right where the post stands
    const moderator = await resolveForumModerator(prisma, user, post.chatId, post.messageId);
    if (moderator === undefined) {
      const hadAssignment = await prisma.forumPostAssignment.count({
        where: { messageId: post.messageId, assigneeId: user.uuid },
      });
      throw forumError('FORBIDDEN', hadAssignment > 0 ? 'assignmentEnded' : 'notAllowed');
    }
    if (post.mergedIntoId !== null) throw forumError('CONFLICT', 'postMerged');

    if (post.status === input.status) {
      if (post.statusChangedById === user.uuid || input.status !== 'DONE') {
        return { status: post.status };
      }
      throw forumError('CONFLICT', 'postAlreadyDone');
    }

    await prisma.forumPost.update({
      where: { messageId: post.messageId },
      data: { status: input.status, statusChangedAt: new Date(), statusChangedById: user.uuid },
    });
    await markForumPostReacted(prisma, post.messageId);
    await recordForumAuditEvent(prisma, {
      action: 'STATUS_CHANGED',
      post: { messageId: post.messageId, chatId: post.chatId, title: post.title },
      topicName: post.topicName,
      actor: { id: user.uuid, name: user.name },
      moderator,
      before: { status: post.status },
      after: { status: input.status },
      note: input.note,
    });
    if (input.status === 'DONE') {
      await endAssignments(prisma, { messageId: post.messageId }, user.uuid);
    }
    // a conversation set to done closes: read only, a new question needs a new one; opened
    // again when a moderator takes the status back
    if (post.isConversation) {
      await prisma.chat.update({
        where: { uuid: post.chatId },
        data: { status: input.status === 'DONE' ? 'CLOSED' : 'OPEN' },
      });
      // open again, it returns to those who hid it, like with a new message
      if (post.status === 'DONE') {
        await unhideMembershipsOnNewMessage({
          prisma,
          chatId: post.chatId,
          chatType: ChatType.FORUM_CONVERSATION,
          senderId: user.uuid,
          afterCommit: ctx.afterTransactionCommit,
        });
      }
    }

    ctx.afterTransactionCommit(() => {
      // a closed conversation kept the Kernteam that answered it; open again, it gets today's
      if (post.isConversation && input.status !== 'DONE' && post.topicChatId !== undefined) {
        syncConversationKernteam(post.topicChatId, post.chatId).catch((error: unknown) => {
          logger.error('Failed to sync the Kernteam of a reopened conversation', {
            error,
            'chat.id': post.chatId,
          });
        });
      }
      logger.info('Forum post status changed', {
        'chat.id': post.chatId,
        'forum.post.id': post.messageId,
        'forum.status': input.status,
        'forum.capacity': moderator.capacity,
      });
      pushForumThread({
        chatId: post.chatId,
        postId: post.messageId,
        postTitle: post.title,
        text: statusPushText(input.status, input.note, ctx.locale),
        actorId: user.uuid,
        senderName: user.name,
        includePiket: false,
      });
    });
    return { status: input.status };
  });

/** Pins a post above the others of its topic, or takes it down again. */
export const setForumPostPinned = trpcBaseProcedure
  .input(z.object({ postId: z.uuid(), pinned: z.boolean() }))
  .use(moderationLimit)
  .use(databaseTransactionWrapper)
  .mutation(async ({ ctx, input }): Promise<{ pinned: boolean }> => {
    const { prisma, user } = ctx;
    const post = await loadPost(prisma, input.postId);
    const moderator = await requireModerator(prisma, user, post, true);
    if (post.isConversation) throw forumError('CONFLICT', 'notInConversation');
    if ((post.pinnedAt !== null) === input.pinned) return { pinned: input.pinned };

    await prisma.forumPost.update({
      where: { messageId: post.messageId },
      data: { pinnedAt: input.pinned ? new Date() : null },
    });
    await recordForumAuditEvent(prisma, {
      action: input.pinned ? 'PINNED' : 'UNPINNED',
      post: { messageId: post.messageId, chatId: post.chatId, title: post.title },
      topicName: post.topicName,
      actor: { id: user.uuid, name: user.name },
      moderator,
    });
    return { pinned: input.pinned };
  });

/** Marks a comment as the answer of a post, shown above the other comments, or clears it. */
export const setForumPostAnswer = trpcBaseProcedure
  .input(z.object({ postId: z.uuid(), commentId: z.uuid().nullable() }))
  .use(moderationLimit)
  .use(databaseTransactionWrapper)
  .mutation(async ({ ctx, input }): Promise<{ answerCommentId: string | null }> => {
    const { prisma, user } = ctx;
    const post = await loadPost(prisma, input.postId);
    const moderator = await requireModerator(prisma, user, post, true);
    if (post.answerMessageId === input.commentId) return { answerCommentId: input.commentId };

    if (input.commentId !== null) {
      const comment = await prisma.message.findUnique({
        where: { uuid: input.commentId },
        select: { parentId: true, deletedAt: true },
      });
      if (comment?.parentId !== post.messageId || comment.deletedAt !== null) {
        throw forumError('NOT_FOUND', 'notAComment');
      }
    }

    await prisma.forumPost.update({
      where: { messageId: post.messageId },
      data: { answerMessageId: input.commentId },
    });
    await recordForumAuditEvent(prisma, {
      action: input.commentId === null ? 'ANSWER_UNMARKED' : 'ANSWER_MARKED',
      post: { messageId: post.messageId, chatId: post.chatId, title: post.title },
      topicName: post.topicName,
      actor: { id: user.uuid, name: user.name },
      moderator,
      commentId: input.commentId ?? post.answerMessageId ?? undefined,
    });
    return { answerCommentId: input.commentId };
  });

/**
 * Merges a duplicate into the post it repeats: the duplicate leaves the lists, its likes count
 * for the other one, and its subscribers follow the other one from now on.
 */
export const mergeForumPost = trpcBaseProcedure
  .input(z.object({ postId: z.uuid(), intoPostId: z.uuid() }))
  .use(moderationLimit)
  .use(databaseTransactionWrapper)
  .mutation(async ({ ctx, input }): Promise<{ mergedIntoId: string }> => {
    const { prisma, user } = ctx;
    const post = await loadPost(prisma, input.postId);
    const into = await loadPost(prisma, input.intoPostId);
    const moderator = await requireModerator(prisma, user, post, true);
    if (post.isConversation) throw forumError('CONFLICT', 'notInConversation');
    if (post.mergedIntoId === into.messageId) return { mergedIntoId: into.messageId };
    if (
      post.messageId === into.messageId ||
      post.chatId !== into.chatId ||
      into.mergedIntoId !== null
    ) {
      throw forumError('BAD_REQUEST', 'mergeIntoItself');
    }

    await prisma.forumPost.update({
      where: { messageId: post.messageId },
      data: { mergedIntoId: into.messageId, pinnedAt: null },
    });
    // a duplicate's own duplicates move along, so nothing points at a merged post
    await prisma.forumPost.updateMany({
      where: { mergedIntoId: post.messageId },
      data: { mergedIntoId: into.messageId },
    });
    const subscribers = await prisma.threadSubscription.findMany({
      where: { messageId: post.messageId },
      select: { userId: true },
    });
    await prisma.threadSubscription.createMany({
      data: subscribers.map(({ userId }) => ({ userId, messageId: into.messageId })),
      skipDuplicates: true,
    });
    await recordForumAuditEvent(prisma, {
      action: 'MERGED',
      post: { messageId: post.messageId, chatId: post.chatId, title: post.title },
      topicName: post.topicName,
      actor: { id: user.uuid, name: user.name },
      moderator,
      after: { intoPostId: into.messageId, intoTitle: into.title },
    });

    ctx.afterTransactionCommit(() => {
      pushForumThread({
        chatId: post.chatId,
        postId: post.messageId,
        postTitle: post.title,
        text: mergedText(into.title)[ctx.locale],
        actorId: user.uuid,
        includePiket: false,
      });
    });
    return { mergedIntoId: into.messageId };
  });

/** Undoes a merge: the post is back in the lists with its own likes. */
export const unmergeForumPost = trpcBaseProcedure
  .input(z.object({ postId: z.uuid() }))
  .use(moderationLimit)
  .use(databaseTransactionWrapper)
  .mutation(async ({ ctx, input }): Promise<{ mergedIntoId: null }> => {
    const { prisma, user } = ctx;
    const post = await loadPost(prisma, input.postId);
    const moderator = await requireModerator(prisma, user, post, true);
    if (post.mergedIntoId === null) return { mergedIntoId: null };

    await prisma.forumPost.update({
      where: { messageId: post.messageId },
      data: { mergedIntoId: null },
    });
    await recordForumAuditEvent(prisma, {
      action: 'UNMERGED',
      post: { messageId: post.messageId, chatId: post.chatId, title: post.title },
      topicName: post.topicName,
      actor: { id: user.uuid, name: user.name },
      moderator,
      before: { intoPostId: post.mergedIntoId },
    });
    return { mergedIntoId: null };
  });

/**
 * Adds one person to a forward: they join the topic for as long as it is open, and the post's
 * thread. Returns the assignment, an open one of theirs for the post if there is one already.
 */
const forwardToPerson = async (
  prisma: PrismaClientOrTransaction,
  post: LoadedPost,
  assigneeId: string,
  by: { uuid: string },
  details: { note: string | undefined; funktionId: string | undefined },
  afterCommit: (callback: () => void) => void,
): Promise<{ id: string; isNew: boolean }> => {
  const open = await prisma.forumPostAssignment.findFirst({
    where: { messageId: post.messageId, assigneeId, endedAt: null, kind: 'HELPER' },
    select: { id: true },
  });
  if (open !== null) return { id: open.id, isNew: false };

  const membership = await prisma.chatMembership.findUnique({
    where: { userId_chatId: { userId: assigneeId, chatId: post.chatId } },
    select: { userId: true },
  });
  if (membership === null) {
    await prisma.chatMembership.create({
      data: {
        userId: assigneeId,
        chatId: post.chatId,
        chatPermission: ChatMembershipPermission.MEMBER,
      },
    });
  }
  // a private conversation they hid is theirs to look after now
  if (membership !== null) {
    await unhideMembershipForUser({
      prisma,
      chatId: post.chatId,
      userId: assigneeId,
      actorId: by.uuid,
      afterCommit,
    });
  }
  const assignment = await prisma.forumPostAssignment.create({
    data: {
      messageId: post.messageId,
      assigneeId,
      assignedById: by.uuid,
      note: details.note ?? null,
      funktionId: details.funktionId ?? null,
      addedMembership: membership === null,
    },
    select: { id: true },
  });
  await prisma.threadSubscription.createMany({
    data: [
      { userId: assigneeId, messageId: post.messageId },
      { userId: by.uuid, messageId: post.messageId },
    ],
    skipDuplicates: true,
  });
  return { id: assignment.id, isNew: true };
};

/** The holders of a function and its label, for a forward to a Ressort. */
const findRessort = async (
  prisma: PrismaClientOrTransaction,
  funktionId: string,
  locale: Locale,
): Promise<{ label: string; holders: { uuid: string; name: string }[] }> => {
  const payload = await getPayload({ config });
  const [directory, holders] = await Promise.all([
    getFunktionDirectory(payload, locale),
    prisma.user.findMany({
      where: { funktionIds: { has: funktionId } },
      select: { uuid: true, name: true },
      orderBy: { name: 'asc' },
    }),
  ]);
  const funktion = directory.get(funktionId);
  // a function the nightly sync removed while the sheet was open
  if (funktion === undefined) throw forumError('NOT_FOUND', 'ressortGone');
  if (holders.length === 0) throw forumError('CONFLICT', 'ressortEmpty');
  return { label: funktion.label, holders };
};

/**
 * Forwards a post: to one person, a helper sent out or someone asked to answer, or to a Ressort,
 * every holder of a function from Funktionen und Adressbuch. Until it is done or handed back,
 * they may see the post, a hidden one included, reply and change its status, and each gets
 * a push. Forwarding is no reaction to the post: it waits in the Zentrale until someone answers.
 */
export const createForumPostAssignment = trpcBaseProcedure
  .input(
    z
      .object({
        postId: z.uuid(),
        assigneeId: z.string().min(1).max(64).optional(),
        funktionId: z.string().min(1).max(64).optional(),
        note: optionalNote,
      })
      .refine((input) => (input.assigneeId === undefined) !== (input.funktionId === undefined), {
        message: 'Forward to a person or to a Ressort.',
      }),
  )
  .use(moderationLimit)
  .use(databaseTransactionWrapper)
  .mutation(async ({ ctx, input }): Promise<{ ids: string[] }> => {
    const { prisma, user } = ctx;
    const post = await loadPost(prisma, input.postId);
    if (post.mergedIntoId !== null) throw forumError('CONFLICT', 'postMerged');
    if (post.status === 'DONE') throw forumError('CONFLICT', 'postAlreadyDone');
    const moderator = await requireModerator(prisma, user, post, true);

    let ressort: { id: string; label: string } | undefined;
    let assignees: { uuid: string; name: string }[];
    if (input.funktionId === undefined) {
      const assignee = await prisma.user.findUnique({
        where: { uuid: input.assigneeId ?? '' },
        select: { uuid: true, name: true },
      });
      if (assignee === null) throw forumError('NOT_FOUND', 'assigneeUnknown');
      assignees = [assignee];
    } else {
      const found = await findRessort(prisma, input.funktionId, ctx.locale);
      ressort = { id: input.funktionId, label: found.label };
      assignees = found.holders;
    }

    const forwarded: { id: string; assignee: { uuid: string; name: string } }[] = [];
    for (const assignee of assignees) {
      const { id, isNew } = await forwardToPerson(
        prisma,
        post,
        assignee.uuid,
        user,
        { note: input.note, funktionId: ressort?.id },
        ctx.afterTransactionCommit,
      );
      if (isNew) forwarded.push({ id, assignee });
    }
    // a replay of the same forward: everyone has it already
    if (forwarded.length === 0) return { ids: [] };

    await recordForumAuditEvent(prisma, {
      action: 'ASSIGNED',
      post: { messageId: post.messageId, chatId: post.chatId, title: post.title },
      topicName: post.topicName,
      actor: { id: user.uuid, name: user.name },
      moderator,
      after: {
        assignmentIds: forwarded.map((entry) => entry.id),
        assigneeIds: forwarded.map((entry) => entry.assignee.uuid),
        assigneeName: ressort?.label ?? forwarded.map((entry) => entry.assignee.name).join(', '),
        ...(ressort === undefined ? {} : { funktionId: ressort.id }),
      },
      note: input.note,
    });

    ctx.afterTransactionCommit(() => {
      logger.info('Forum post forwarded', {
        'chat.id': post.chatId,
        'forum.post.id': post.messageId,
        'forum.capacity': moderator.capacity,
        'forum.forward.ressort': ressort !== undefined,
        'forum.forward.count': forwarded.length,
      });
      const capacity = forumCapacityLabel[moderator.capacity][ctx.locale];
      const headline = assignedText(user.name, capacity)[ctx.locale];
      for (const { assignee } of forwarded) {
        pushForumPerson({
          chatId: post.chatId,
          postId: post.messageId,
          postTitle: post.title,
          text: input.note === undefined ? headline : `${headline}: ${input.note}`,
          recipientId: assignee.uuid,
          isDuty: true,
        });
      }
    });
    return { ids: forwarded.map((entry) => entry.id) };
  });

/**
 * Ends an assignment: a moderator withdraws a forward, or its assignee hands it back, or
 * someone gives back a post they took. Handing back a forward to a Ressort hands it back for
 * all its holders, since the Ressort had it, not one of them.
 */
export const endForumPostAssignment = trpcBaseProcedure
  .input(z.object({ assignmentId: z.uuid() }))
  .use(moderationLimit)
  .use(databaseTransactionWrapper)
  .mutation(async ({ ctx, input }): Promise<{ ended: boolean }> => {
    const { prisma, user } = ctx;
    const assignment = await prisma.forumPostAssignment.findUnique({
      where: { id: input.assignmentId },
      select: {
        messageId: true,
        endedAt: true,
        kind: true,
        funktionId: true,
        assigneeId: true,
        assignee: { select: { name: true } },
      },
    });
    if (assignment === null) throw forumError('NOT_FOUND', 'postGone');
    if (assignment.endedAt !== null) return { ended: true };

    const post = await loadPost(prisma, assignment.messageId);
    const ownOne = assignment.assigneeId === user.uuid;
    const moderator = await requireModerator(prisma, user, post, !ownOne);

    if (assignment.kind === 'CLAIM') {
      await endAssignments(
        prisma,
        { messageId: post.messageId, id: input.assignmentId },
        user.uuid,
      );
      return { ended: true };
    }

    const siblings =
      assignment.funktionId === null
        ? [{ id: input.assignmentId, assigneeId: assignment.assigneeId }]
        : await prisma.forumPostAssignment.findMany({
            where: {
              messageId: post.messageId,
              funktionId: assignment.funktionId,
              kind: 'HELPER',
              endedAt: null,
            },
            select: { id: true, assigneeId: true },
          });
    for (const sibling of siblings) {
      await endAssignments(prisma, { messageId: post.messageId, id: sibling.id }, user.uuid);
    }
    await recordForumAuditEvent(prisma, {
      action: 'ASSIGNMENT_ENDED',
      post: { messageId: post.messageId, chatId: post.chatId, title: post.title },
      topicName: post.topicName,
      actor: { id: user.uuid, name: user.name },
      moderator,
      before: {
        assignmentIds: siblings.map((sibling) => sibling.id),
        assigneeName: assignment.assignee.name,
        ...(assignment.funktionId === null ? {} : { funktionId: assignment.funktionId }),
      },
    });

    ctx.afterTransactionCommit(() => {
      for (const sibling of siblings) {
        if (sibling.assigneeId === user.uuid) continue;
        pushForumPerson({
          chatId: post.chatId,
          postId: post.messageId,
          postTitle: post.title,
          text: assignmentEndedText(user.name)[ctx.locale],
          recipientId: sibling.assigneeId,
          isDuty: true,
        });
      }
    });
    return { ended: true };
  });

/**
 * "Ich übernehme": the caller handles the post, which everyone at the Zentrale sees, so nobody
 * answers it a second time. Others may still step in; taking it from someone ends their claim.
 * Changes nothing about the post itself, its status included.
 */
export const claimForumPost = trpcBaseProcedure
  .input(z.object({ postId: z.uuid() }))
  .use(moderationLimit)
  .use(databaseTransactionWrapper)
  .mutation(async ({ ctx, input }): Promise<{ id: string }> => {
    const { prisma, user } = ctx;
    await prisma.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${input.postId}, 2))`;
    const post = await loadPost(prisma, input.postId);
    if (post.status === 'DONE') throw forumError('CONFLICT', 'postAlreadyDone');
    // whoever it was forwarded to may take it too
    await requireModerator(prisma, user, post, false);

    const claims = await prisma.forumPostAssignment.findMany({
      where: { messageId: post.messageId, kind: 'CLAIM', endedAt: null },
      select: { id: true, assigneeId: true },
    });
    const own = claims.find((claim) => claim.assigneeId === user.uuid);
    if (own !== undefined) return { id: own.id };
    if (claims.length > 0) {
      await prisma.forumPostAssignment.updateMany({
        where: { id: { in: claims.map((claim) => claim.id) } },
        data: { endedAt: new Date(), endedById: user.uuid },
      });
    }
    const claim = await prisma.forumPostAssignment.create({
      data: {
        messageId: post.messageId,
        kind: 'CLAIM',
        assigneeId: user.uuid,
        assignedById: user.uuid,
      },
      select: { id: true },
    });
    await prisma.threadSubscription.createMany({
      data: [{ userId: user.uuid, messageId: post.messageId }],
      skipDuplicates: true,
    });
    return { id: claim.id };
  });

/**
 * Moves a post to another topic, with its comments, likes, status and history, for one that was
 * written in the wrong place. Its author has to be in the new topic, or they would lose their
 * own post; a private conversation stays a conversation.
 */
export const moveForumPost = trpcBaseProcedure
  .input(z.object({ postId: z.uuid(), topicId: z.uuid() }))
  .use(moderationLimit)
  .use(databaseTransactionWrapper)
  .mutation(async ({ ctx, input }): Promise<{ topicId: string }> => {
    const { prisma, user } = ctx;
    const post = await loadPost(prisma, input.postId);
    if (post.chatId === input.topicId) return { topicId: post.chatId };
    if (post.mergedIntoId !== null) throw forumError('CONFLICT', 'postMerged');
    const moderator = await requireModerator(prisma, user, post, true);
    if (post.isConversation) throw forumError('CONFLICT', 'notInConversation');

    const target = await prisma.chat.findUnique({
      where: { uuid: input.topicId },
      select: { uuid: true, name: true, type: true, archivedAt: true },
    });
    if (target?.type !== ChatType.FORUM || target.archivedAt !== null) {
      throw forumError('NOT_FOUND', 'topicGone');
    }
    // the move is the moderator's in both topics
    if (!isFullModerator(await resolveForumModerator(prisma, user, target.uuid))) {
      throw forumError('FORBIDDEN', 'notAllowed');
    }
    if (post.senderId !== null) {
      const authorIn = await prisma.chatMembership.count({
        where: { chatId: target.uuid, userId: post.senderId },
      });
      if (authorIn === 0) throw forumError('CONFLICT', 'authorNotInTopic');
    }

    await prisma.message.updateMany({
      where: { OR: [{ uuid: post.messageId }, { parentId: post.messageId }] },
      data: { chatId: target.uuid },
    });
    await prisma.forumPost.update({
      where: { messageId: post.messageId },
      data: { chatId: target.uuid },
    });
    // the posts merged into it follow, so their likes still count for it
    await prisma.forumPost.updateMany({
      where: { mergedIntoId: post.messageId },
      data: { chatId: target.uuid },
    });
    await prisma.message.updateMany({
      where: { forumPost: { mergedIntoId: post.messageId } },
      data: { chatId: target.uuid },
    });
    // the post leaves one topic's messages and joins another's, without a new position in
    // either, see `Chat.contentChangeSeq`
    await bumpChatContentChangeSeq(prisma, post.chatId);
    await bumpChatContentChangeSeq(prisma, target.uuid);
    await recordForumAuditEvent(prisma, {
      action: 'MOVED',
      post: { messageId: post.messageId, chatId: target.uuid, title: post.title },
      topicName: target.name,
      actor: { id: user.uuid, name: user.name },
      moderator,
      before: { topicId: post.chatId, topicName: post.topicName },
      after: { topicId: target.uuid, topicName: target.name },
    });

    ctx.afterTransactionCommit(() => {
      logger.info('Forum post moved', {
        'chat.id': target.uuid,
        'forum.post.id': post.messageId,
        'forum.capacity': moderator.capacity,
      });
      if (post.senderId !== null && post.senderId !== user.uuid) {
        pushForumPerson({
          chatId: target.uuid,
          postId: post.messageId,
          postTitle: post.title,
          text: movedText(post.topicName, target.name)[ctx.locale],
          recipientId: post.senderId,
          isDuty: false,
        });
      }
    });
    return { topicId: target.uuid };
  });

/** Subscribes to every new post of a topic, or stops. Comments follow the post's subscription. */
export const updateForumTopicSubscription = trpcBaseProcedure
  .input(z.object({ topicId: z.uuid(), subscribed: z.boolean() }))
  .mutation(async ({ ctx, input }): Promise<{ subscribed: boolean }> => {
    const { count } = await ctx.prisma.chatMembership.updateMany({
      where: { userId: ctx.user.uuid, chatId: input.topicId, chat: { type: ChatType.FORUM } },
      data: { subscribedAt: input.subscribed ? new Date() : null },
    });
    if (count === 0) throw forumError('FORBIDDEN', 'notInTopic');
    return { subscribed: input.subscribed };
  });

/**
 * For the Kernteam of a topic: whether its new private conversations push to the caller. Off,
 * they start muted for them; ones already open keep their own setting.
 */
export const updateForumTopicConversationPush = trpcBaseProcedure
  .input(z.object({ topicId: z.uuid(), enabled: z.boolean() }))
  .mutation(async ({ ctx, input }): Promise<{ enabled: boolean }> => {
    const { count } = await ctx.prisma.chatMembership.updateMany({
      where: { userId: ctx.user.uuid, chatId: input.topicId, chat: { type: ChatType.FORUM } },
      data: { forumConversationPushOff: !input.enabled },
    });
    if (count === 0) throw forumError('FORBIDDEN', 'notInTopic');
    return { enabled: input.enabled };
  });

/** Subscribes to the comments and status changes of one post, or stops. */
export const updateForumPostSubscription = trpcBaseProcedure
  .input(z.object({ postId: z.uuid(), subscribed: z.boolean() }))
  .mutation(async ({ ctx, input }): Promise<{ subscribed: boolean }> => {
    const { prisma, user } = ctx;
    const post = await prisma.forumPost.findFirst({
      where: {
        messageId: input.postId,
        chat: { chatMemberships: { some: { userId: user.uuid } } },
      },
      select: { messageId: true },
    });
    const visibility =
      post === null ? undefined : await findForumPostVisibility(prisma, post.messageId);
    // a post waiting for approval or a hidden one: only for those who see it, or its pushes
    // would tell the rest of the topic what it says
    if (
      post === null ||
      visibility === undefined ||
      (input.subscribed && !(await canSeeForumPost(prisma, user, visibility)))
    ) {
      throw forumError('NOT_FOUND', 'postGone');
    }
    await (input.subscribed
      ? prisma.threadSubscription.upsert({
          where: { userId_messageId: { userId: user.uuid, messageId: post.messageId } },
          create: { userId: user.uuid, messageId: post.messageId },
          update: {},
        })
      : prisma.threadSubscription.deleteMany({
          where: { userId: user.uuid, messageId: post.messageId },
        }));
    return { subscribed: input.subscribed };
  });

/**
 * Approves a post that waited for it, while the admin panel holds new posts back: it becomes
 * public, and only now do its pushes go out. Rejecting is deleting it, `removeForumMessage`.
 */
export const approveForumPost = trpcBaseProcedure
  .input(z.object({ postId: z.uuid() }))
  .use(moderationLimit)
  .use(databaseTransactionWrapper)
  .mutation(async ({ ctx, input }): Promise<{ approved: boolean }> => {
    const { prisma, user } = ctx;
    const post = await loadPost(prisma, input.postId);
    const moderator = await requireModerator(prisma, user, post, true);
    const row = await prisma.forumPost.findUniqueOrThrow({
      where: { messageId: post.messageId },
      select: {
        approvedAt: true,
        message: {
          select: {
            createdAt: true,
            sender: { select: { name: true } },
            contentVersions: { take: 1, orderBy: { revision: 'desc' }, select: { payload: true } },
          },
        },
      },
    });
    // a second moderator, or a double tap: nothing more to do
    if (row.approvedAt !== null) return { approved: true };

    await prisma.forumPost.update({
      where: { messageId: post.messageId },
      data: { approvedAt: new Date(), approvedById: user.uuid },
    });
    // the post becomes visible to the whole topic without a new position, so the counter
    // marks the change, see `Chat.contentChangeSeq`
    await bumpChatContentChangeSeq(prisma, post.chatId);
    await recordForumAuditEvent(prisma, {
      action: 'APPROVED',
      post: { messageId: post.messageId, chatId: post.chatId, title: post.title },
      topicName: post.topicName,
      actor: { id: user.uuid, name: user.name },
      moderator,
    });

    const content = readForumPostContent(row.message.contentVersions[0]?.payload);
    ctx.afterTransactionCommit(() => {
      logger.info('Forum post approved', {
        'chat.id': post.chatId,
        'forum.post.id': post.messageId,
        'forum.capacity': moderator.capacity,
      });
      if (post.senderId === null) return;
      announceForumPost({
        chatId: post.chatId,
        postId: post.messageId,
        title: post.title,
        text: content.text === '' ? post.title : content.text,
        rawText: content.text,
        images: content.images,
        topicName: post.topicName,
        senderId: post.senderId,
        senderName: row.message.sender?.name ?? '',
        byTopicAdmin: false,
        createdAt: row.message.createdAt,
      });
    });
    return { approved: true };
  });
