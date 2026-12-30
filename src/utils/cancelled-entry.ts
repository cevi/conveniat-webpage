/**
 * Whether a block or a shift was cancelled. It stays in the programme, marked, and counts as not
 * taking place everywhere else. A phone's copy from before the field existed has none.
 */
export const isCancelled = (entry: { cancelledAt?: string | null | undefined }): boolean =>
  typeof entry.cancelledAt === 'string' && entry.cancelledAt !== '';

/** The entries that do take place, for a `where` on the blocks or the shifts. */
export const TAKES_PLACE = { cancelledAt: { exists: false } } as const;
