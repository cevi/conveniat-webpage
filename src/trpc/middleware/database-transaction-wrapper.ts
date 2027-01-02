import { middleware } from '@/trpc/init';
import { createLogger } from '@/utils/server-logger';

const logger = createLogger('trpc:transaction');

/**
 * Wraps the procedure in a database transaction.
 *
 * Writes only become visible to other connections once the transaction
 * commits, so side effects that make clients re-read the database (e.g.
 * realtime pub/sub announcements) must not run inside the handler — a client
 * could refetch before the commit and cache the stale state. Register such
 * effects via `ctx.afterTransactionCommit`; they run once the transaction has
 * committed and are discarded when the procedure fails.
 *
 * A procedure that fails leaves nothing behind: whatever it wrote through `ctx.prisma`
 * is rolled back, and the caller gets its error unchanged.
 */
export const databaseTransactionWrapper = middleware(async ({ ctx, next }) => {
  const afterCommitCallbacks: Array<() => void> = [];

  const result = await ctx.prisma.$transaction(async (tx) => {
    const outcome = await next({
      ctx: {
        prisma: tx,
        afterTransactionCommit: (callback: () => void): void => {
          afterCommitCallbacks.push(callback);
        },
      },
    });
    // `next()` reports a failure in its result and never throws; Prisma rolls back only on a throw
    if (!outcome.ok) throw outcome.error;
    return outcome;
  });

  for (const callback of afterCommitCallbacks) {
    try {
      callback();
    } catch (error) {
      logger.error('An after-commit callback failed', { error });
    }
  }

  return result;
});
