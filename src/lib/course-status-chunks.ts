/**
 * How the Programm splits its blocks into `getCourseStatuses` requests.
 *
 * The Programm asks for the bulk statuses in chunks of blocks
 * (`src/features/schedule/context/schedule-status-context.tsx`), and the offline download
 * prefetches the very same chunks (`src/lib/chat-sync.ts`). Both have to split the ids
 * identically, or their query keys diverge and the prefetch is thrown away unread. The server
 * caps one request at `MAX_COURSE_IDS_PER_STATUS_REQUEST`, and the batched-URL limit in
 * `src/trpc/client.tsx` is sized to carry one of these chunks in a single input.
 */
export const COURSE_STATUS_CHUNK_SIZE = 40;

/** Splits course ids into the chunks `getCourseStatuses` is asked in, keeping their order. */
export const chunkCourseIds = (courseIds: readonly string[]): string[][] =>
  Array.from({ length: Math.ceil(courseIds.length / COURSE_STATUS_CHUNK_SIZE) }, (_, index) =>
    courseIds.slice(
      index * COURSE_STATUS_CHUNK_SIZE,
      index * COURSE_STATUS_CHUNK_SIZE + COURSE_STATUS_CHUNK_SIZE,
    ),
  );
