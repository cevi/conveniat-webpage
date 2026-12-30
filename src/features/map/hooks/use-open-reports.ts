import type { ForumPostSummary } from '@/lib/forum-shared';
import { useTRPC } from '@/trpc/client';
import { useQuery } from '@tanstack/react-query';

/** More open reports about one place than anybody reads; from here on the count says so. */
export const OPEN_REPORTS_LIMIT = 20;

/**
 * The open forum posts about a place, newest first.
 *
 * @param annotationId - the map entry of the place
 * @param enabled - whether the user can read the forum
 */
export const useOpenReports = (
  annotationId: string,
  enabled: boolean,
): readonly ForumPostSummary[] => {
  const trpc = useTRPC();
  const { data } = useQuery(
    trpc.forum.getForumPostList.queryOptions(
      { annotationId, status: 'active', limit: OPEN_REPORTS_LIMIT },
      { enabled },
    ),
  );
  return enabled ? (data?.items ?? []) : [];
};
