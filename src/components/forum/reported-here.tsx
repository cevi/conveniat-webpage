'use client';

import { useToggleForumLike } from '@/hooks/use-toggle-forum-like';
import type { ForumPostSummary } from '@/lib/forum-shared';
import { FORUM_LIKE_EMOJI, forumStatusLabel } from '@/lib/forum-shared';
import { problemReportText } from '@/lib/problem-report-texts';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { ThumbsUp } from 'lucide-react';
import Link from 'next/link';
import type React from 'react';

/** The open reports about a place, each with "Ich auch", so nobody reports it a second time. */
export const ReportedHere: React.FC<{
  posts: readonly Pick<ForumPostSummary, 'id' | 'title' | 'status' | 'likeCount' | 'likedByMe'>[];
  locale: Locale;
}> = ({ posts, locale }) => {
  const like = useToggleForumLike();
  if (posts.length === 0) return <></>;
  return (
    <ul className="border-line divide-line divide-y overflow-hidden rounded-[14px] border bg-white">
      {posts.map((post) => (
        <li key={post.id} className="flex min-h-14 items-center gap-2 py-1.5 pr-2 pl-3.5">
          <Link
            href={`/app/forum/${post.id}`}
            className="focus-visible:focus-surface min-w-0 flex-1"
          >
            <span className="text-heading block truncate text-[14px] font-semibold">
              {post.title}
            </span>
            <span className="text-[12px] text-green-700">
              {forumStatusLabel[post.status][locale]} · {post.likeCount} 👍
            </span>
          </Link>
          <button
            type="button"
            aria-pressed={post.likedByMe}
            disabled={like.isPending}
            onClick={() => like.mutate({ messageId: post.id, emoji: FORUM_LIKE_EMOJI })}
            className={cn(
              'focus-visible:focus-surface flex h-11 shrink-0 cursor-pointer items-center gap-1 rounded-xl border px-3 text-[13px] font-bold',
              post.likedByMe
                ? 'bg-conveniat-green border-conveniat-green text-white'
                : 'border-tint-line bg-tint text-conveniat-green',
            )}
          >
            <ThumbsUp
              className={cn('h-4 w-4', post.likedByMe && 'fill-current')}
              aria-hidden="true"
            />
            {problemReportText.meToo[locale]}
          </button>
        </li>
      ))}
    </ul>
  );
};
