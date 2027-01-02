import {
  getJobQueueRuns,
  type JobQueueRun,
} from '@/features/payload-cms/payload-cms/tasks/job-queues';
import { startRedisLease } from '@/lib/redis-lease';
import { createLogger } from '@/utils/server-logger';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import type { Payload } from 'payload';

const logger = createLogger('job-runner');

const TICK_MS = 10_000;
const LEASE_KEY = 'payload-jobs:runner-lease';
const LEASE_TTL_MS = 30_000;

/**
 * Schedules and runs the job queues on whichever replica holds the runner lease.
 *
 * Payload's `autoRun` ticks on every replica at once, and its scheduler is not safe for that: it
 * counts the waiting jobs of a task and queues one when there are none, and two replicas both
 * count none. Running it on one replica at a time closes that. The other replica takes over within
 * the lease TTL once the holder stops renewing.
 *
 * Without Redis nobody holds the lease and no jobs run, rather than both replicas running them.
 *
 * One pass schedules all queues, and two passes never overlap. Payload reads the last runs of
 * every queue when a pass starts and writes all of them back, so a second pass at the same time
 * would put an old last run back, and the tasks of that queue would be due again on every tick.
 * see: https://github.com/payloadcms/payload/issues/20156
 *
 * Each queue then runs on its own and skips a tick while its previous run is still going, so a
 * long mail run does not hold up the default queue, and a run never overlaps itself.
 *
 * @returns a function that stops the ticks and the lease renewal
 */
export const startJobRunner = (payload: Payload): (() => void) => {
  const queueRuns = getJobQueueRuns();
  if (queueRuns.length === 0) return (): void => {};

  const lease = startRedisLease({
    key: LEASE_KEY,
    holder: `${os.hostname()}/${randomUUID()}`,
    ttlMs: LEASE_TTL_MS,
    renewEveryMs: TICK_MS,
  });

  const runningQueues = new Set<string>();

  const runQueue = async ({ queue, limit, silent }: JobQueueRun): Promise<void> => {
    if (runningQueues.has(queue)) return;
    runningQueues.add(queue);
    try {
      await payload.jobs.run({ queue, limit, silent });
    } catch (error: unknown) {
      logger.error('Job queue run failed', { queue, error });
    } finally {
      runningQueues.delete(queue);
    }
  };

  let scheduling = false;

  const tick = async (): Promise<void> => {
    if (scheduling || !lease.isHeld()) return;
    scheduling = true;
    try {
      if (payload.config.jobs.scheduling === true) {
        await payload.jobs.handleSchedules({ allQueues: true });
      }
    } catch (error: unknown) {
      logger.error('Scheduling the jobs failed', { error });
      return;
    } finally {
      scheduling = false;
    }
    // Scheduling can wait on Mongo for long enough that the lease lapsed meanwhile, and then
    // another replica is already running the queues.
    if (!lease.isHeld()) return;
    for (const queueRun of queueRuns) void runQueue(queueRun);
  };

  const interval = setInterval(() => void tick(), TICK_MS);

  return (): void => {
    clearInterval(interval);
    lease.stop();
  };
};
