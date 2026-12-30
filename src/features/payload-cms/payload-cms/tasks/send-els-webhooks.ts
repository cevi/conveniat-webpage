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
import { runElsWebhookMinute } from '@/lib/els-webhook/els-webhook';
import { readFeatureFlag } from '@/lib/read-feature-flags';
import type { TaskConfig } from 'payload';
import { countRunnableOrActiveJobsForQueue } from 'payload';

/**
 * Gives the Einsatzleitsystem its sign of life once a minute, and sends the alerts that are due
 * again. The replica that changes an alert sends it right away, so this is not how an alert
 * normally gets there. See `@/lib/els-webhook/els-webhook`.
 */
export const sendElsWebhooksTask: TaskConfig<'sendElsWebhooks'> = {
  slug: 'sendElsWebhooks',
  retries: 0,
  schedule: [
    {
      cron: '* * * * *',
      queue: DEFAULT_QUEUE,
      hooks: {
        beforeSchedule: async ({ queueable, req }): Promise<ScheduleDecision> => {
          // off by default on every deployment, so most of them never queue a job for it
          if (!(await readFeatureFlag('elsWebhookEnabled'))) return skipSchedule();

          await cleanupCompletedScheduledJobs(req, 'sendElsWebhooks');
          // one run takes a few seconds at most; one unfinished after five belongs to a
          // replica that is gone
          await cleanupStaleScheduledJobs(req, 'sendElsWebhooks', 5);

          const runnableOrActiveJobsForQueue = await countRunnableOrActiveJobsForQueue({
            queue: queueable.scheduleConfig.queue,
            req,
            taskSlug: 'sendElsWebhooks',
            onlyScheduled: true,
          });

          return scheduleUnlessQueued(runnableOrActiveJobsForQueue, queueable.waitUntil);
        },
      },
    },
  ],
  inputSchema: [],
  handler: async (): Promise<{ output: Record<string, unknown> }> => {
    await runElsWebhookMinute();
    return { output: {} };
  },
};
