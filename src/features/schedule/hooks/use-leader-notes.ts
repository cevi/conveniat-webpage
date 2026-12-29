'use client';

import type { LeaderNotes } from '@/features/schedule/api/viewer';
import type { RouterOutputs } from '@/trpc/client';
import { useTRPC } from '@/trpc/client';
import { isUnavailable, queryAvailability } from '@/utils/query-availability';

import type { UseQueryResult } from '@tanstack/react-query';
import { useQuery } from '@tanstack/react-query';

const LEADER_NOTES_STALE_TIME = 1000 * 60 * 5;

/**
 * The notes for Leitende of every block, as the offline download saved them. Loads nothing on a
 * phone without a download, and refreshes the saved answer like every other query once it is
 * there. `null` says that the user may not read them.
 */
export const useSavedLeaderNotes = (): UseQueryResult<
  RouterOutputs['schedule']['getLeaderNotesList'],
  unknown
> => {
  const trpc = useTRPC();
  return useQuery(
    trpc.schedule.getLeaderNotesList.queryOptions(undefined, {
      enabled: ({ state }) => state.data !== undefined,
      staleTime: LEADER_NOTES_STALE_TIME,
    }),
  );
};

/**
 * What a block holds for the people running it: from the server, or from the offline download
 * while the server cannot be asked.
 *
 * @param id - the block
 * @param hasLeaderSection - whether the programme says that the block has notes for Leitende
 * @param enabled - whether there is a block to ask for
 */
export const useLeaderNotes = (
  id: string,
  hasLeaderSection: boolean,
  enabled: boolean,
): {
  /** `null` for everybody else, `undefined` while nothing is known. */
  leaderNotes: LeaderNotes | null | undefined;
  /** Why a leader does not see notes the block has. */
  missingLeaderNotes: 'offline' | 'error' | undefined;
  retry: () => void;
} => {
  const trpc = useTRPC();
  const notesQuery = useQuery(
    trpc.schedule.getLeaderNotes.queryOptions(
      { id },
      { enabled, staleTime: LEADER_NOTES_STALE_TIME, refetchOnWindowFocus: false },
    ),
  );
  const saved = useSavedLeaderNotes();
  const { data: isLeader } = useQuery(
    trpc.schedule.getLeaderAccess.queryOptions(undefined, { staleTime: LEADER_NOTES_STALE_TIME }),
  );

  // The newer answer counts: it has the latest edit, and knows when the right was taken away.
  let leaderNotes = notesQuery.data;
  if (saved.data !== undefined && saved.dataUpdatedAt >= notesQuery.dataUpdatedAt) {
    // a block the programme got after the download is not in the saved answer
    leaderNotes = saved.data?.[id] ?? (saved.data && hasLeaderSection ? notesQuery.data : null);
  }

  const availability = queryAvailability(notesQuery);
  const isMissing = leaderNotes === undefined && hasLeaderSection && isLeader === true;

  return {
    leaderNotes,
    missingLeaderNotes: isMissing && isUnavailable(availability) ? availability : undefined,
    retry: () => void notesQuery.refetch(),
  };
};
