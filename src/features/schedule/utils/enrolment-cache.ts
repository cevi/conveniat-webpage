import type { CourseStatusShared } from '@/features/schedule/api/get-course-statuses';
import type { TrpcQueries } from '@/trpc/client';
import type { QueryKey } from '@tanstack/react-query';

/**
 * The two caches an enrolment mutation changes on screen (#2546): the Programm's status chunks
 * (`getCourseStatuses`, asked in the chunks of `chunkCourseIds`) and the user's own enrolments
 * (`getMyEnrollments`, the source of `isEnrolled` since #3014). A mutation patches them before
 * its request goes out, so the button shows the new state without waiting for the round trip,
 * and a refusal puts them back the way they were.
 */

/** A block the user joins or leaves, and the way its enrolment count moves. */
export interface EnrolmentChange {
  courseId: string;
  /** `1` when the user joins the block, `-1` when they leave it. */
  delta: 1 | -1;
}

/** One cached status chunk an enrolment change touches, and what it held before the patch. */
export interface PatchedStatusChunk {
  queryKey: QueryKey;
  /** the ids the chunk asked for, so the refetch can target exactly this chunk */
  courseIds: string[];
  /** what the chunk held before the optimistic patch, `undefined` if it held nothing */
  previous: Record<string, CourseStatusShared> | undefined;
}

/** What the optimistic patch changed, so a refusal can undo it and the refetch can confirm it. */
export interface EnrolmentCacheUndo {
  chunks: PatchedStatusChunk[];
  previousMyEnrollments: string[] | undefined;
}

/**
 * The cached status chunks whose ids hold one of `courseIds`. A block sits in more than one of
 * them: the list page and the detail page ask for their own chunks, and the list stays mounted
 * behind the detail page, so every one of them shows the count and has to change together.
 */
const findChunksHolding = (
  { trpc, queryClient }: TrpcQueries,
  courseIds: readonly string[],
): { queryKey: QueryKey; courseIds: string[] }[] => {
  const found = queryClient.getQueryCache().findAll({
    queryKey: trpc.schedule.getCourseStatuses.pathFilter().queryKey,
  });
  const chunks: { queryKey: QueryKey; courseIds: string[] }[] = [];
  for (const query of found) {
    // a tRPC key without a prefix is `[path, { input, type }]`; a key this app did not write
    // is left alone rather than guessed at
    const ids = (query.queryKey[1] as { input?: { courseIds?: unknown } } | undefined)?.input
      ?.courseIds;
    if (!Array.isArray(ids)) continue;
    if (!courseIds.some((courseId) => ids.includes(courseId))) continue;
    chunks.push({ queryKey: query.queryKey, courseIds: ids as string[] });
  }
  return chunks;
};

/**
 * The chunk's statuses with each changed block's count moved by its delta. A block the chunk's
 * answer does not hold is left alone: the server left it out, and there is no count to move.
 */
const withCountDelta = (
  statuses: Record<string, CourseStatusShared> | undefined,
  changes: EnrolmentChange[],
): Record<string, CourseStatusShared> | undefined => {
  if (statuses === undefined) return undefined;
  let patched: Record<string, CourseStatusShared> | undefined;
  for (const change of changes) {
    const status = statuses[change.courseId];
    if (status === undefined) continue;
    patched ??= { ...statuses };
    patched[change.courseId] = { ...status, enrolledCount: status.enrolledCount + change.delta };
  }
  return patched ?? statuses;
};

/**
 * The user's enrolments with each changed block added or removed. Read defensively: a persisted
 * cache written by an older build may hold something else, and that is left alone.
 */
const withEnrolmentIds = (
  enrolledIds: string[] | undefined,
  changes: EnrolmentChange[],
): string[] | undefined => {
  if (!Array.isArray(enrolledIds)) return undefined;
  const ids = new Set(enrolledIds);
  let changed = false;
  for (const change of changes) {
    if (change.delta === 1) {
      if (!ids.has(change.courseId)) {
        ids.add(change.courseId);
        changed = true;
      }
    } else if (ids.delete(change.courseId)) {
      changed = true;
    }
  }
  return changed ? [...ids] : enrolledIds;
};

/**
 * Puts the two enrolment caches the way they look after `changes`, before the request goes out,
 * and returns what it changed, so a refusal can undo it and the refetch can confirm it. A query
 * that is not cached is left alone: a chunk never asked for holds nothing to show, and the
 * refetch of {@link invalidateEnrolmentQueries} brings it.
 */
export const applyEnrolmentChanges = async (
  queries: TrpcQueries,
  changes: EnrolmentChange[],
): Promise<EnrolmentCacheUndo> => {
  const { trpc, queryClient } = queries;

  const affectedChunks = findChunksHolding(
    queries,
    changes.map((change) => change.courseId),
  );
  const myEnrollmentsKey = trpc.schedule.getMyEnrollments.queryKey();

  // an in-flight refetch of a query the patch writes to would land on top of it
  await queryClient.cancelQueries({ queryKey: myEnrollmentsKey });
  for (const affectedChunk of affectedChunks) {
    await queryClient.cancelQueries({ queryKey: affectedChunk.queryKey });
  }

  // read and write the cache in one synchronous pass, so nothing lands between the snapshot
  // the undo holds and the patch it has to put back
  const chunks: PatchedStatusChunk[] = [];
  for (const affectedChunk of affectedChunks) {
    const current = queryClient.getQueryData<Record<string, CourseStatusShared>>(
      affectedChunk.queryKey,
    );
    const patched = withCountDelta(current, changes);
    if (patched !== undefined && patched !== current) {
      queryClient.setQueryData(affectedChunk.queryKey, patched);
    }
    chunks.push({
      queryKey: affectedChunk.queryKey,
      courseIds: affectedChunk.courseIds,
      previous: current,
    });
  }

  const previousMyEnrollments = queryClient.getQueryData<string[]>(myEnrollmentsKey);
  const patchedEnrolments = withEnrolmentIds(previousMyEnrollments, changes);
  if (patchedEnrolments !== undefined && patchedEnrolments !== previousMyEnrollments) {
    queryClient.setQueryData(myEnrollmentsKey, patchedEnrolments);
  }

  return { chunks, previousMyEnrollments };
};

/**
 * Puts back what {@link applyEnrolmentChanges} changed, when the server refused. A chunk that
 * held nothing before was never patched, and writing `undefined` back leaves it alone.
 */
export const undoEnrolmentChanges = (
  queries: TrpcQueries,
  undo: EnrolmentCacheUndo | undefined,
): void => {
  if (undo === undefined) return;
  const { trpc, queryClient } = queries;
  for (const chunk of undo.chunks) {
    queryClient.setQueryData(chunk.queryKey, chunk.previous);
  }
  queryClient.setQueryData(trpc.schedule.getMyEnrollments.queryKey(), undo.previousMyEnrollments);
};

/**
 * Refetches exactly what an enrolment change touched: the chunks that hold its blocks, the
 * singular status the detail page reads for the roster, and the user's enrolments. The
 * optimistic patch said what the screen shows while the request is out; the server's answer
 * confirms or corrects it.
 */
export const invalidateEnrolmentQueries = (
  queries: TrpcQueries,
  undo: EnrolmentCacheUndo | undefined,
  courseId: string,
): void => {
  const { trpc, queryClient } = queries;
  for (const chunk of undo?.chunks ?? []) {
    void queryClient.invalidateQueries(
      trpc.schedule.getCourseStatuses.queryFilter({ courseIds: chunk.courseIds }),
    );
  }
  void queryClient.invalidateQueries(trpc.schedule.getCourseStatus.queryFilter({ courseId }));
  void queryClient.invalidateQueries(trpc.schedule.getMyEnrollments.pathFilter());
};
