import type { UnavailableQuery } from '@/components/ui/query-unavailable';
import { QueryUnavailable } from '@/components/ui/query-unavailable';
import { forumText } from '@/features/chat/components/forum/forum-texts';
import type { Locale } from '@/types/types';
import { isUnavailable, queryAvailability } from '@/utils/query-availability';
import type React from 'react';

/** The row of a forum search whose results did not come, which is not a search without any. */
export const ForumSearchUnavailable: React.FC<{ query: UnavailableQuery; locale: Locale }> = ({
  query,
  locale,
}) =>
  isUnavailable(queryAvailability(query)) && (
    <li>
      <QueryUnavailable query={query} errorTitle={forumText.searchFailed[locale]} locale={locale} />
    </li>
  );
