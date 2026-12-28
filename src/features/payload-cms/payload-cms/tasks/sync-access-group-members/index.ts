import { environmentVariables } from '@/config/environment-variables';
import {
  cleanupCompletedScheduledJobs,
  cleanupStaleScheduledJobs,
  DEFAULT_QUEUE,
} from '@/features/payload-cms/payload-cms/tasks/cleanup-stale-jobs';
import {
  scheduleUnlessQueued,
  type ScheduleDecision,
} from '@/features/payload-cms/payload-cms/tasks/schedule-decision';
import { storeAccessGroupSizes } from '@/features/payload-cms/payload-cms/utils/access-group-sizes';
import { syncAccessGroupMembers } from '@/features/payload-cms/payload-cms/utils/sync-access-group-members';
import { Hitobito, HITOBITO_CONFIG } from '@/lib/hitobito';
import { withSpan } from '@/utils/tracing-helpers';
import type { PayloadRequest, TaskConfig } from 'payload';
import { countRunnableOrActiveJobsForQueue } from 'payload';

/**
 * Whether the deployment reads the same Cevi.DB its users log in with. Person and group ids of
 * another one, like the test instance, belong to other people.
 */
const readsTheLoginDatabase = (): boolean =>
  HITOBITO_CONFIG.apiToken !== '' &&
  HITOBITO_CONFIG.baseUrl !== '' &&
  new URL(HITOBITO_CONFIG.baseUrl).origin ===
    new URL(environmentVariables.HITOBITO_BASE_URL).origin;

/** Keeps the members of the Cevi.DB groups with rights current, every hour and on one worker. */
export const syncAccessGroupMembersTask: TaskConfig<'syncAccessGroupMembers'> = {
  slug: 'syncAccessGroupMembers',
  retries: 0,
  schedule: [
    {
      cron: '20 * * * *', // away from the full hour, when the nightly syncs start
      queue: DEFAULT_QUEUE,
      hooks: {
        beforeSchedule: async ({ queueable, req }): Promise<ScheduleDecision> => {
          await cleanupCompletedScheduledJobs(req, 'syncAccessGroupMembers');
          await cleanupStaleScheduledJobs(req, 'syncAccessGroupMembers', 60);

          const runnableOrActiveJobsForQueue = await countRunnableOrActiveJobsForQueue({
            queue: queueable.scheduleConfig.queue,
            req,
            taskSlug: 'syncAccessGroupMembers',
            onlyScheduled: true,
          });

          return scheduleUnlessQueued(runnableOrActiveJobsForQueue, queueable.waitUntil);
        },
      },
    },
  ],
  inputSchema: [],
  handler: async ({
    req: request,
  }: {
    req: PayloadRequest;
  }): Promise<{ output: Record<string, unknown> }> => {
    const { payload } = request;
    if (!readsTheLoginDatabase()) {
      payload.logger.debug('No API token for the Cevi.DB of the login, not syncing group members');
      return { output: { skipped: true } };
    }

    const startedAt = Date.now();
    try {
      const result = await withSpan('access_groups.sync', async (span) => {
        // the token alone, so an expired browser session does not stop the sync
        const { groups } = Hitobito.create({ ...HITOBITO_CONFIG, browserCookie: '' });
        const synced = await syncAccessGroupMembers(payload, {
          getGroupName: (groupId) => groups.getGroupName(groupId),
          listRoles: (groupId) => groups.listRoles(groupId),
        });
        try {
          const { redis } = await import('@/lib/db/redis');
          await storeAccessGroupSizes(redis, synced.groupSizes);
        } catch (error: unknown) {
          // the rights are synced; only the access overview lacks a number until the next run
          payload.logger.warn({ err: error }, 'Could not store the sizes of the Cevi.DB groups');
        }
        span.setAttributes({
          'access_groups.read': synced.read,
          'access_groups.not_readable': synced.notReadable.length,
          'access_groups.failed': synced.failed.length,
          'access_groups.users_written': synced.usersWritten,
          'access_groups.users_failed': synced.usersFailed,
        });
        return synced;
      });
      payload.logger.info(
        {
          'access_groups.read': result.read,
          'access_groups.not_readable': result.notReadable,
          'access_groups.failed': result.failed,
          'access_groups.users_written': result.usersWritten,
          'access_groups.users_failed': result.usersFailed,
          'duration.ms': Date.now() - startedAt,
        },
        'Synced the members of the Cevi.DB groups with rights',
      );
      return { output: { ...result } };
    } catch (error: unknown) {
      // A job's error is only kept on its document; logged here, it reaches Loki as well.
      payload.logger.error(
        { err: error, 'duration.ms': Date.now() - startedAt },
        'Syncing the members of the Cevi.DB groups with rights failed; the rights stay as they were',
      );
      throw error;
    }
  },
};
