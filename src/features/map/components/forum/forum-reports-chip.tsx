'use client';

import { forumMapText } from '@/features/map/components/forum/forum-map-texts';
import {
  setForumReportsShown,
  useForumAvailable,
  useForumReportsShown,
} from '@/features/map/components/forum/use-forum-reports-layer';
import { MapFilterChip } from '@/features/map/components/map-filter-chip';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import type { Locale } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { MessageCircleQuestion } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import type React from 'react';

/**
 * The chip at the end of the map's filters that shows the forum's reports and takes them away
 * again. It renders nothing where there is no forum to show or while the composer picks a spot.
 */
export const ForumReportsChip: React.FC = () => {
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const isPicking = useSearchParams().get('pickForum') === '1';
  const available = useForumAvailable(locale);
  const shown = useForumReportsShown();

  if (!available || isPicking) return <></>;
  return (
    <MapFilterChip
      label={forumMapText.reports[locale]}
      Icon={MessageCircleQuestion}
      chosen={shown}
      onClick={() => setForumReportsShown(!shown, { remember: true })}
    />
  );
};
