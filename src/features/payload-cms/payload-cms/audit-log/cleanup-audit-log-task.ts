import { AUDIT_RETENTION_YEARS } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import { deleteOldLoginAddresses } from '@/features/payload-cms/payload-cms/audit-log/login-addresses';
import {
  cleanupCompletedScheduledJobs,
  cleanupStaleScheduledJobs,
  DEFAULT_QUEUE,
} from '@/features/payload-cms/payload-cms/tasks/cleanup-stale-jobs';
import {
  scheduleUnlessQueued,
  type ScheduleDecision,
} from '@/features/payload-cms/payload-cms/tasks/schedule-decision';
import prisma from '@/lib/db/prisma';
import type { TaskConfig } from 'payload';
import { countRunnableOrActiveJobsForQueue } from 'payload';

const SLUG = 'cleanupAuditLog';

/**
 * Everything before this is deleted. A day later than the trigger on the table allows, so a
 * database whose clock differs from ours never refuses the whole cleanup.
 */
export const auditLogCutoff = (now: Date): Date => {
  const cutoff = new Date(now);
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - AUDIT_RETENTION_YEARS);
  cutoff.setUTCDate(cutoff.getUTCDate() - 1);
  return cutoff;
};

/** Deletes the entries of the audit log that are older than its retention, once a night. */
export const cleanupAuditLogTask: TaskConfig<'cleanupAuditLog'> = {
  slug: SLUG,
  retries: 0,
  schedule: [
    {
      cron: '30 3 * * *', // every night at half past three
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
  handler: async ({ req }): Promise<{ output: Record<string, unknown> }> => {
    const { count } = await prisma.auditEvent.deleteMany({
      where: { createdAt: { lt: auditLogCutoff(new Date()) } },
    });
    if (count > 0) {
      req.payload.logger.info({ 'audit.deleted': count }, 'Deleted old entries of the audit log');
    }
    const addresses = await deleteOldLoginAddresses(new Date());
    if (addresses > 0) {
      req.payload.logger.info(
        { 'audit.deleted_addresses': addresses },
        'Deleted old IP addresses of login entries',
      );
    }
    return { output: { deleted: count, deletedAddresses: addresses } };
  },
};
