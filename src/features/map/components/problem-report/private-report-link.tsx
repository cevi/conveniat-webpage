'use client';

import { forumMapText } from '@/features/map/components/forum/forum-map-texts';
import { composerHrefFor } from '@/features/map/utils/nearest-annotation';
import { useTRPC } from '@/trpc/client';
import type { Locale } from '@/types/types';
import { useQuery } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
import Link from 'next/link';
import type React from 'react';

/** Whether a topic of the user takes private conversations with its Kernteam. */
export const useTakesPrivateReports = (): boolean => {
  const trpc = useTRPC();
  const { data: topics } = useQuery(trpc.forum.getForumTopicList.queryOptions({}));
  // absent in a cache from before private conversations
  return topics?.some((topic) => topic.allowsPrivateConversations === true) === true;
};

/** A private word to a Kernteam about a place; nothing while no topic of the user takes one. */
export const PrivateReportLink: React.FC<{
  coordinates: [number, number];
  annotation: { id: string; title: string };
  locale: Locale;
}> = ({ coordinates, annotation, locale }) => {
  const takesPrivateReports = useTakesPrivateReports();
  if (!takesPrivateReports) return <></>;
  return (
    <Link
      href={composerHrefFor(coordinates, annotation, undefined, { private: true })}
      className="focus-visible:focus-surface hover:bg-quiet flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl text-[13px] font-semibold text-green-800"
    >
      <Lock className="h-4 w-4" aria-hidden="true" />
      {forumMapText.privateReport[locale]}
    </Link>
  );
};
