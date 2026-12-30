'use client';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/buttons/button';
import type { SheetSnap } from '@/components/ui/peek-sheet';
import { SHEET_PEEK_ATTRIBUTE } from '@/components/ui/peek-sheet';
import { SectionLabel } from '@/components/ui/section-label';
import { forumMapText } from '@/features/map/components/forum/forum-map-texts';
import {
  ANNOTATION_DRAWER_ATTRIBUTE,
  BELOW_MAP_SEARCH,
} from '@/features/map/utils/annotation-focus';
import { composerHrefFor, type NearbyAnnotation } from '@/features/map/utils/nearest-annotation';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { useToggleForumLike } from '@/hooks/use-toggle-forum-like';
import { FORUM_LIKE_EMOJI, forumStatusLabel, type ForumPostSummary } from '@/lib/forum-shared';
import { problemReportText } from '@/lib/problem-report-texts';
import { useTRPC } from '@/trpc/client';
import type { Locale } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { Lock, Plus, ThumbsUp } from 'lucide-react';
import Link from 'next/link';
import type React from 'react';
import { useState } from 'react';

import { useQuery } from '@tanstack/react-query';

/** A post on the map. A link can also lead to a private conversation, which the lists leave out. */
export type ForumMapPost = ForumPostSummary & { conversation?: object | null };

const countText = (
  count: number,
  one: Record<Locale, string>,
  many: Record<Locale, string>,
  locale: Locale,
): string => (count === 1 ? one[locale] : many[locale].replace('{{count}}', String(count)));

/** One report: where it stands, how many it affects, and "Ich auch". */
const ForumReportRow: React.FC<{ post: ForumMapPost; locale: Locale }> = ({ post, locale }) => {
  const like = useToggleForumLike();
  return (
    <li className="flex min-h-14 items-center gap-2 py-1.5 pr-2 pl-3.5">
      <Link
        href={`/app/forum/${post.id}`}
        className="focus-visible:focus-surface flex min-h-11 min-w-0 flex-1 flex-col justify-center rounded-xl"
      >
        <span className="text-heading truncate text-[14px] font-semibold">{post.title}</span>
        <span className="text-[12px] text-green-700">
          {forumStatusLabel[post.status][locale]}
          {post.likeCount > 0 &&
            ` · ${countText(post.likeCount, forumMapText.oneAffected, forumMapText.affected, locale)}`}
        </span>
      </Link>
      {/* nobody else reads a private conversation, so nobody else is affected by it too */}
      {post.conversation == undefined && (
        <Button
          variant="quiet"
          size="touch"
          aria-pressed={post.likedByMe}
          disabled={like.isPending}
          onClick={() => like.mutate({ messageId: post.id, emoji: FORUM_LIKE_EMOJI })}
          className={cn('shrink-0 gap-1.5 px-3 text-[13px] font-bold', post.likedByMe && 'bg-chip')}
        >
          <ThumbsUp className={cn(post.likedByMe && 'fill-current')} aria-hidden="true" />
          {forumMapText.meToo[locale]}
        </Button>
      )}
    </li>
  );
};

/** A new report about the spot, or a private word to a Kernteam about it. */
const ForumSpotActions: React.FC<{
  spot: [number, number];
  annotation: NearbyAnnotation | undefined;
  topicId: string | null;
  locale: Locale;
  onLeave: () => void;
}> = ({ spot, annotation, topicId, locale, onLeave }) => {
  const trpc = useTRPC();
  const { data: topics } = useQuery(trpc.forum.getForumTopicList.queryOptions({}));
  // a topic takes private conversations; absent in a cache from before them
  const takesPrivate =
    Array.isArray(topics) && topics.some((topic) => topic.allowsPrivateConversations === true);
  return (
    <>
      <Button asChild variant="primary" size="touch" className="w-full [&_svg]:size-5">
        <Link href={composerHrefFor(spot, annotation, topicId, { report: true })} onClick={onLeave}>
          <Plus aria-hidden="true" />
          {problemReportText.title[locale]}
        </Link>
      </Button>
      {takesPrivate && (
        <Link
          href={composerHrefFor(spot, annotation, topicId, { private: true })}
          onClick={onLeave}
          className="focus-visible:focus-surface hover:bg-quiet mt-1 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl text-[14px] font-semibold text-green-800"
        >
          <Lock className="h-4 w-4" aria-hidden="true" />
          {forumMapText.privateReport[locale]}
        </Link>
      )}
    </>
  );
};

/**
 * What the forum knows about a spot of the map and what to do there: the reports first, so nobody
 * reports the same thing twice, then a new one. Open while there is a `spot`, beside the map like
 * the details of a place, as high as what it has to say.
 */
export const ForumSpotSheet: React.FC<{
  spot: [number, number] | undefined;
  /** the map entry the spot belongs to, which names it */
  annotation: NearbyAnnotation | undefined;
  posts: readonly ForumMapPost[];
  topicId: string | null;
  onClose: () => void;
}> = ({ spot, annotation, posts, topicId, onClose }) => {
  const locale = useCurrentLocale(i18nConfig) as Locale;
  // how far the user pulled the sheet of one spot says nothing about the next
  const [pulled, setPulled] = useState<{ spot: [number, number]; snap: SheetSnap } | undefined>();
  return (
    <BottomSheet
      modal={false}
      snap={pulled !== undefined && pulled.spot === spot ? pulled.snap : 'peek'}
      onSnapChange={(snap) => spot !== undefined && setPulled({ spot, snap })}
      contentKey={spot?.join('/') ?? ''}
      areaAttribute={ANNOTATION_DRAWER_ATTRIBUTE}
      dockedTop={BELOW_MAP_SEARCH}
      open={spot !== undefined}
      onOpenChange={(next) => !next && onClose()}
      title={
        annotation === undefined
          ? forumMapText.reportHere[locale]
          : forumMapText.nearPlace[locale].replace('{{place}}', () => annotation.title)
      }
    >
      <div {...{ [SHEET_PEEK_ATTRIBUTE]: '' }}>
        {posts.length > 0 && (
          <section className="mb-3">
            <SectionLabel as="h3" className="mb-2">
              {countText(
                posts.length,
                forumMapText.oneReportHere,
                forumMapText.reportsHere,
                locale,
              )}
            </SectionLabel>
            <ul className="border-line divide-line divide-y overflow-hidden rounded-[14px] border bg-white">
              {posts.map((post) => (
                <ForumReportRow key={post.id} post={post} locale={locale} />
              ))}
            </ul>
          </section>
        )}
        {spot !== undefined && (
          <ForumSpotActions
            spot={spot}
            annotation={annotation}
            topicId={topicId}
            locale={locale}
            onLeave={onClose}
          />
        )}
      </div>
    </BottomSheet>
  );
};
