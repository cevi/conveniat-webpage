import {
  PUBLIC_FORUM_POST_WHERE,
  topicForumPostsWhere,
} from '@/features/chat/api/forum/forum-post-where';
import { findForumPostsMatching, searchWordsOf } from '@/features/chat/api/forum/forum-search';
import prisma from '@/lib/db/prisma';
import type { ForumPostKindValue, ForumPostStatusValue } from '@/lib/forum-shared';
import type { Prisma } from '@/lib/prisma/client';
import type { Endpoint, PayloadHandler, PayloadRequest } from 'payload';
import { z } from 'zod';

/** A post of the forum as the picker of an announcement shows it. */
export interface ForumPostOption {
  id: string;
  title: string;
  topicName: string;
  kind: ForumPostKindValue;
  status: ForumPostStatusValue;
  answered: boolean;
  commentCount: number;
}

/** What the picker says about the post an announcement points to. */
export interface ChosenForumPost {
  /** Null for a post that is gone, or that the editor does not see. */
  post: ForumPostOption | null;
  /** Someone in the channel is not in the topic of the post, so they do not see it. */
  isHiddenFromSome: boolean;
}

/** As many as fit below the field without scrolling far; another word narrows the rest down. */
const MAX_POSTS = 10;

/**
 * The posts an editor may point an announcement to: those of the topics they are in themselves,
 * and of these only what everybody in the topic reads. A post waiting for approval, a hidden one
 * and a private conversation with a Kernteam are not among them.
 */
const findPosts = async (
  userId: string,
  where: Prisma.ForumPostWhereInput,
): Promise<(ForumPostOption & { topicId: string })[]> => {
  const posts = await prisma.forumPost.findMany({
    where: { AND: [topicForumPostsWhere(userId), PUBLIC_FORUM_POST_WHERE, where] },
    select: {
      messageId: true,
      chatId: true,
      title: true,
      kind: true,
      status: true,
      answerMessageId: true,
      chat: { select: { name: true } },
      message: { select: { _count: { select: { replies: { where: { deletedAt: null } } } } } },
    },
    orderBy: { createdAt: 'desc' },
    take: MAX_POSTS,
  });
  return posts.map((post) => ({
    id: post.messageId,
    topicId: post.chatId,
    title: post.title,
    topicName: post.chat.name,
    kind: post.kind,
    status: post.status,
    answered: post.answerMessageId !== null,
    commentCount: post.message._count.replies,
  }));
};

/** The posts that match `?query=`, the best match first; without a query the newest ones. */
const searchHandler: PayloadHandler = async (request) => {
  const userId = request.user?.id ?? '';
  const query = request.searchParams.get('query')?.trim() ?? '';
  if (query === '') return Response.json({ posts: await findPosts(userId, {}) });

  const scores = await findForumPostsMatching(prisma, userId, searchWordsOf(query));
  const posts = await findPosts(userId, { messageId: { in: [...scores.keys()] } });
  return Response.json({
    posts: posts.toSorted((a, b) => (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0)),
  });
};

/** Whether someone in the channel is not in the topic; false while no channel is chosen. */
const isHiddenFromSome = async (
  request: PayloadRequest,
  channelId: string,
  topicId: string,
): Promise<boolean> => {
  if (channelId === '') return false;
  const channel = await request.payload.findByID({
    collection: 'announcement-channels',
    id: channelId,
    depth: 0,
    select: { chatUuid: true },
    // the channel may be deleted while the announcement is open
    disableErrors: true,
    req: request,
  });
  const outsider = await prisma.chatMembership.findFirst({
    where: {
      chatId: channel?.chatUuid ?? '',
      user: { chatMemberships: { none: { chatId: topicId } } },
    },
    select: { userId: true },
  });
  return outsider !== null;
};

/** The post `?id=`, and whether everybody in the channel `?channel=` sees it. */
const chosenPostHandler: PayloadHandler = async (request) => {
  const id = z.uuid().safeParse(request.searchParams.get('id'));
  const nothing: ChosenForumPost = { post: null, isHiddenFromSome: false };
  if (!id.success) return Response.json(nothing);

  const [found] = await findPosts(request.user?.id ?? '', { messageId: id.data });
  if (found === undefined) return Response.json(nothing);
  const { topicId, ...post } = found;
  const channelId = request.searchParams.get('channel') ?? '';
  const chosen: ChosenForumPost = {
    post,
    isHiddenFromSome: await isHiddenFromSome(request, channelId, topicId),
  };
  return Response.json(chosen);
};

/**
 * The endpoints the forum post field of an announcement calls: `/forum-posts` to search and
 * `/forum-post` for the one it points to.
 *
 * @param mayManage - who writes the announcements
 */
export const announcementForumPostEndpoints = (
  mayManage: (args: { req: PayloadRequest }) => boolean,
): Endpoint[] => {
  const guarded =
    (handler: PayloadHandler): PayloadHandler =>
    (request) =>
      mayManage({ req: request })
        ? handler(request)
        : Response.json({ error: 'Unauthorized' }, { status: 401 });
  return [
    { path: '/forum-posts', method: 'get', handler: guarded(searchHandler) },
    { path: '/forum-post', method: 'get', handler: guarded(chosenPostHandler) },
  ];
};
