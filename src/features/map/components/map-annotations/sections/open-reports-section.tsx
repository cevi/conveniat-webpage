'use client';

import { ReportedHere } from '@/components/forum/reported-here';
import { SectionLabel } from '@/components/ui/section-label';
import { forumMapText } from '@/features/map/components/forum/forum-map-texts';
import {
  PrivateReportLink,
  useTakesPrivateReports,
} from '@/features/map/components/problem-report/private-report-link';
import type { ForumPostSummary } from '@/lib/forum-shared';
import type { Locale } from '@/types/types';
import type React from 'react';

/** How many open reports the place lists; the forum has them all. */
const MAX_SHOWN = 5;

/**
 * What is already reported about a place, so nobody reports it a second time, and a private
 * conversation with a Kernteam for what does not belong in public.
 */
export const OpenReportsSection: React.FC<{
  posts: readonly ForumPostSummary[];
  coordinates: [number, number];
  annotation: { id: string; title: string };
  locale: Locale;
}> = ({ posts, coordinates, annotation, locale }) => {
  const takesPrivateReports = useTakesPrivateReports();
  if (posts.length === 0 && !takesPrivateReports) return <></>;
  return (
    <section className="space-y-2 pt-3 pb-4">
      <SectionLabel as="h3">{forumMapText.forum[locale]}</SectionLabel>
      <ReportedHere posts={posts.slice(0, MAX_SHOWN)} locale={locale} />
      <PrivateReportLink coordinates={coordinates} annotation={annotation} locale={locale} />
    </section>
  );
};
