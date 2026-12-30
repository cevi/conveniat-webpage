import type { Prisma } from '@/lib/prisma/client';

/**
 * The conditions the lists of posts are built from. Free of the Payload config, because the
 * announcements, which are part of that config, use them as well.
 */

/** The posts in the lists of the topics someone belongs to, restricted ones included. */
export const topicForumPostsWhere = (userId: string): Prisma.ForumPostWhereInput => ({
  mergedIntoId: null,
  message: { deletedAt: null },
  chat: {
    type: 'FORUM',
    archivedAt: null,
    chatMemberships: { some: { userId } },
  },
});

/** A post everybody in its topic reads: approved, and hidden by nobody. */
export const PUBLIC_FORUM_POST_WHERE = {
  approvedAt: { not: null },
  message: { forumRemoval: { is: null } },
} satisfies Prisma.ForumPostWhereInput;
