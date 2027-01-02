import { deleteOldAdminSessions } from '@/features/next-auth/admin-mode/admin-sessions';
import { deleteOldAuditAddresses } from '@/features/payload-cms/payload-cms/audit-log/audit-addresses';
import { AUDIT_RETENTION_YEARS } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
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

/**
 * Deletes the entries older than the retention and returns how many. The app may not delete from
 * the table, the function owned by `audit_log_owner` may; `createdAt` holds UTC without a time
 * zone.
 */
const deleteExpiredEntries = async (now: Date): Promise<number> => {
  const cutoff = auditLogCutoff(now).toISOString();
  const [{ deleted } = { deleted: 0 }] = await prisma.$queryRaw<{ deleted: number }[]>`
    SELECT audit_event_delete_expired((${cutoff}::timestamptz AT TIME ZONE 'UTC')::timestamp(3))
      AS deleted`;
  return deleted;
};

/**
 * Deletes the entries of the audit log that are older than its retention, once a night, the full
 * addresses of entries after theirs and the admin sessions after theirs.
 */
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
    const now = new Date();
    // independent of each other, so that one failing does not keep the other's data
    const [entries, addresses, adminSessions] = await Promise.allSettled([
      deleteExpiredEntries(now),
      deleteOldAuditAddresses(now),
      deleteOldAdminSessions(now),
    ]);
    if (entries.status === 'fulfilled' && entries.value > 0) {
      req.payload.logger.info(
        { 'audit.deleted': entries.value },
        'Deleted old entries of the audit log',
      );
    }
    if (addresses.status === 'fulfilled' && addresses.value > 0) {
      req.payload.logger.info(
        { 'audit.deleted_addresses': addresses.value },
        'Deleted old IP addresses of entries',
      );
    }
    if (adminSessions.status === 'fulfilled' && adminSessions.value > 0) {
      req.payload.logger.info(
        { 'audit.deleted_admin_sessions': adminSessions.value },
        'Deleted old admin sessions',
      );
    }
    if (entries.status === 'rejected') throw entries.reason;
    if (addresses.status === 'rejected') throw addresses.reason;
    if (adminSessions.status === 'rejected') throw adminSessions.reason;
    return {
      output: {
        deleted: entries.value,
        deletedAddresses: addresses.value,
        deletedAdminSessions: adminSessions.value,
      },
    };
  },
};
