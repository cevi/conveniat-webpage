import { MCP_ENTITY } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import { recordAuditEvent } from '@/features/payload-cms/payload-cms/audit-log/record-audit-event';
import {
  getRefusedRequests,
  settleRefusedRequests,
} from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-refused-requests';
import {
  cleanupCompletedScheduledJobs,
  cleanupStaleScheduledJobs,
  DEFAULT_QUEUE,
} from '@/features/payload-cms/payload-cms/tasks/cleanup-stale-jobs';
import {
  scheduleUnlessQueued,
  type ScheduleDecision,
} from '@/features/payload-cms/payload-cms/tasks/schedule-decision';
import type { TaskConfig } from 'payload';
import { countRunnableOrActiveJobsForQueue } from 'payload';

const SLUG = 'recordRefusedMcpRequests';

/** Writes one entry an hour about the MCP requests without a valid key, if there were any. */
export const recordRefusedMcpRequestsTask: TaskConfig<'recordRefusedMcpRequests'> = {
  slug: SLUG,
  retries: 0,
  schedule: [
    {
      cron: '40 * * * *', // away from the full hour, when the nightly syncs start
      queue: DEFAULT_QUEUE,
      hooks: {
        beforeSchedule: async ({ queueable, req }): Promise<ScheduleDecision> => {
          await cleanupCompletedScheduledJobs(req, SLUG);
          await cleanupStaleScheduledJobs(req, SLUG, 60);
          const pending = await countRunnableOrActiveJobsForQueue({
            queue: queueable.scheduleConfig.queue,
            req,
            taskSlug: SLUG,
            onlyScheduled: true,
          });
          return scheduleUnlessQueued(pending, queueable.waitUntil);
        },
      },
    },
  ],
  inputSchema: [],
  handler: async (): Promise<{ output: Record<string, unknown> }> => {
    const refused = await getRefusedRequests();
    if (refused.missing + refused.wrong > 0) {
      await recordAuditEvent({
        actorId: null,
        actorName: '',
        actorRoles: [],
        channel: 'mcp',
        area: 'mcp',
        action: 'mcp-refused',
        entity: MCP_ENTITY,
        details: { refused },
      });
      // only now, so that a log that cannot be written loses no number
      await settleRefusedRequests(refused);
    }
    return { output: { ...refused } };
  },
};
