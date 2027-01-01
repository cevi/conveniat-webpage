import {
  cleanupCompletedScheduledJobs,
  cleanupStaleScheduledJobs,
  DEFAULT_QUEUE,
} from '@/features/payload-cms/payload-cms/tasks/cleanup-stale-jobs';
import {
  scheduleUnlessQueued,
  skipSchedule,
  type ScheduleDecision,
} from '@/features/payload-cms/payload-cms/tasks/schedule-decision';
import type { PayloadRequest, TaskConfig } from 'payload';
import { countRunnableOrActiveJobsForQueue } from 'payload';

/**
 * Keeps the stored Cevi.DB browser session from timing out.
 *
 * Hitobito ends a session after thirty minutes without a request. Ten minutes after Cevi.DB last
 * answered, a run asks again, and while Cevi.DB cannot be reached the next one follows every
 * minute. That state is in Redis, so it outlives the replica. See `keepCeviDatabaseSessionAlive`.
 */
export const keepCeviDatabaseSessionAliveTask: TaskConfig<'keepCeviDbSessionAlive'> = {
  slug: 'keepCeviDbSessionAlive',
  retries: 0,
  schedule: [
    {
      cron: '* * * * *',
      queue: DEFAULT_QUEUE,
      hooks: {
        beforeSchedule: async ({ queueable, req }): Promise<ScheduleDecision> => {
          await cleanupCompletedScheduledJobs(req, 'keepCeviDbSessionAlive');
          // One page request; a run still open after two minutes belongs to a replica that is
          // gone. The cleanup spares the job of a replica that still sends its heartbeat.
          await cleanupStaleScheduledJobs(req, 'keepCeviDbSessionAlive', 2);

          const { wasCeviDatabaseSessionUsedRecently } =
            await import('@/features/payload-cms/payload-cms/utils/cevidb-session-keepalive');
          const { redis } = await import('@/lib/db/redis');
          if (await wasCeviDatabaseSessionUsedRecently(redis)) return skipSchedule();

          const runnableOrActiveJobsForQueue = await countRunnableOrActiveJobsForQueue({
            queue: queueable.scheduleConfig.queue,
            req,
            taskSlug: 'keepCeviDbSessionAlive',
            onlyScheduled: true,
          });

          return scheduleUnlessQueued(runnableOrActiveJobsForQueue, queueable.waitUntil);
        },
      },
    },
  ],
  inputSchema: [],
  handler: async ({
    req,
  }: {
    req: PayloadRequest;
  }): Promise<{ output: Record<string, unknown> }> => {
    const { keepCeviDatabaseSessionAlive, rememberCeviDatabaseAnswer } =
      await import('@/features/payload-cms/payload-cms/utils/cevidb-session-keepalive');
    const { redis } = await import('@/lib/db/redis');
    const session = await keepCeviDatabaseSessionAlive(req.payload, redis);
    if (session !== 'unreachable') await rememberCeviDatabaseAnswer(redis);
    return { output: { session } };
  },
};
