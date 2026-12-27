import type { Payload, PayloadRequest } from 'payload';

export const DEFAULT_QUEUE = 'default';
export const MAIL_QUEUE = 'mail';

/**
 * Maximum number of permanently failed scheduled jobs kept per task slug.
 * Frequent tasks (every minute) would otherwise accumulate ~1440 records per day during an outage.
 */
export const MAX_RETAINED_FAILED_SCHEDULED_JOBS = 50;

/**
 * Deletes job documents by id through a `where` query rather than `delete({ id })`.
 * If another replica already deleted some or all of the ids, a `where` delete succeeds quietly
 * instead of throwing `NotFound` and aborting `beforeSchedule`.
 */
async function deleteJobsByIds(payload: Payload, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const result = await payload.delete({
    collection: 'payload-jobs',
    where: {
      id: { in: ids },
    },
  });
  if (result.errors.length > 0) {
    payload.logger.error(
      { errors: result.errors },
      `Failed to delete ${result.errors.length} payload-jobs document(s) during cleanup`,
    );
  }
}

async function getActiveWorkerJobIds(payload: Payload): Promise<Set<string>> {
  const twoMinutesAgo = new Date();
  twoMinutesAgo.setMinutes(twoMinutesAgo.getMinutes() - 2);

  const activeWorkersResult = await payload.find({
    collection: 'payload-workers',
    where: {
      lastHeartbeat: { greater_than: twoMinutesAgo.toISOString() },
    },
    limit: 100,
    pagination: false,
    depth: 0,
    context: { internal: true },
  });

  // `activeJobId` is the single claim a replica of the previous release writes. Reading both
  // keeps a job claimed by either version safe for as long as a rolling deploy runs the two
  // side by side.
  return new Set(
    activeWorkersResult.docs
      .flatMap((w) => [...(w.activeJobIds ?? []).map((entry) => entry.jobId), w.activeJobId])
      .filter((id): id is string => typeof id === 'string' && id.length > 0),
  );
}

const PRUNE_BATCH_SIZE = 100;

/**
 * Bounds the number of permanently failed scheduled jobs retained for a task slug so a lasting
 * outage on a frequent task cannot grow `payload-jobs` without limit. Keeps the newest
 * `maxRetained` failed scheduled jobs and deletes older ones in batches.
 *
 * @param request The Payload request object
 * @param taskSlug The slug of the task to prune
 * @param maxRetained Maximum number of failed scheduled jobs to keep (default 50)
 */
export async function pruneFailedScheduledJobs(
  request: PayloadRequest,
  taskSlug: string,
  maxRetained: number = MAX_RETAINED_FAILED_SCHEDULED_JOBS,
): Promise<void> {
  const keep = Math.max(0, Math.floor(maxRetained));
  const failedJobs = await request.payload.find({
    collection: 'payload-jobs',
    where: {
      and: [
        { taskSlug: { equals: taskSlug } },
        { hasError: { equals: true } },
        { 'meta.scheduled': { equals: true } },
        // A manually rerun failed job (`runByID`) temporarily has `processing: true` while
        // `hasError` is still `true`; never prune it while it runs.
        { processing: { not_equals: true } },
      ],
    },
    sort: ['-createdAt', '-id'],
    limit: keep + PRUNE_BATCH_SIZE,
    pagination: false,
    select: { createdAt: true },
    depth: 0,
  });

  const excessFailedJobs = failedJobs.docs.slice(keep);
  if (excessFailedJobs.length === 0) return;

  const activeWorkerJobIds = await getActiveWorkerJobIds(request.payload);
  const deletableIds = excessFailedJobs
    .filter((job) => !activeWorkerJobIds.has(job.id))
    .map((job) => job.id);

  if (deletableIds.length > 0) {
    request.payload.logger.debug(
      `Pruning ${deletableIds.length} oldest failed ${taskSlug} job(s) beyond retention limit of ${keep}`,
    );
    await deleteJobsByIds(request.payload, deletableIds);
  }
}

/**
 * Cleans up stale incomplete scheduled jobs (e.g. from process crashes or OOM kills)
 * that would otherwise permanently block the scheduler, and bounds retained failed jobs.
 *
 * `countRunnableOrActiveJobsForQueue` already excludes properly errored jobs
 * (those with the `error` field set), so permanently failed jobs do not block scheduling and
 * are kept for inspection up to {@link MAX_RETAINED_FAILED_SCHEDULED_JOBS} per task.
 * Crash-orphaned jobs lack an error record and remain counted as active indefinitely, so they
 * are still removed here.
 *
 * @param request The Payload request object
 * @param taskSlug The slug of the task to clean up
 * @param maxAgeMinutes How long an incomplete job may sit past its start time before it counts as
 *                      stale. Default is 10080 (7 days). Set per-task based on its expected maximum runtime.
 */
export async function cleanupStaleScheduledJobs(
  request: PayloadRequest,
  taskSlug: string,
  maxAgeMinutes: number = 7 * 24 * 60, // 7 days default
): Promise<void> {
  const cutoffDate = new Date();
  cutoffDate.setMinutes(cutoffDate.getMinutes() - maxAgeMinutes);

  const staleJobs = await request.payload.find({
    collection: 'payload-jobs',
    where: {
      and: [
        { taskSlug: { equals: taskSlug } },
        { completedAt: { exists: false } },
        // Permanently failed jobs keep `completedAt` unset and carry both `hasError: true` and
        // `error`. Requiring both keeps real failure records for operators while still cleaning
        // up a job missing `error`, which `countRunnableOrActiveJobsForQueue` would count as active.
        {
          or: [{ hasError: { not_equals: true } }, { error: { exists: false } }],
        },
        { 'meta.scheduled': { equals: true } },
        { createdAt: { less_than: cutoffDate.toISOString() } },
        // A scheduled job is created as soon as the scheduler decides the occurrence,
        // and then waits for its `waitUntil`. Age alone would therefore declare the
        // next nightly run stale hours before it is due and delete it, so a job that
        // has not reached its start time yet is never stale. Jobs from before the
        // scheduler passed `waitUntil` on carry none and are judged by age as before.
        {
          or: [
            { waitUntil: { exists: false } },
            { waitUntil: { less_than: cutoffDate.toISOString() } },
          ],
        },
      ],
    },
    limit: 100,
    pagination: false,
    depth: 0,
  });

  if (staleJobs.docs.length > 0) {
    const activeWorkerJobIds = await getActiveWorkerJobIds(request.payload);
    const actuallyStaleJobs = staleJobs.docs.filter((job) => !activeWorkerJobIds.has(job.id));

    if (actuallyStaleJobs.length > 0) {
      request.payload.logger.warn(
        `Cleaning up ${actuallyStaleJobs.length} stale ${taskSlug} job(s) older than ${maxAgeMinutes} minutes`,
      );
      await deleteJobsByIds(
        request.payload,
        actuallyStaleJobs.map((job) => job.id),
      );
    }
  }

  await pruneFailedScheduledJobs(request, taskSlug);
}

/**
 * Cleans up completed scheduled jobs for a specific task slug to keep the database size in check.
 * This is safe to run in beforeSchedule since the job being scheduled hasn't started yet,
 * and the previous job is fully completed. Failed jobs are left for {@link pruneFailedScheduledJobs}.
 *
 * @param request The Payload request object
 * @param taskSlug The slug of the task to clean up
 */
export async function cleanupCompletedScheduledJobs(
  request: PayloadRequest,
  taskSlug: string,
): Promise<void> {
  const completedJobs = await request.payload.find({
    collection: 'payload-jobs',
    where: {
      and: [
        { taskSlug: { equals: taskSlug } },
        { completedAt: { exists: true } },
        { hasError: { not_equals: true } },
        { processing: { not_equals: true } },
        { 'meta.scheduled': { equals: true } },
      ],
    },
    limit: 100, // Clean up in batches of 100 to prevent long-running queries
    pagination: false,
    depth: 0,
  });

  if (completedJobs.docs.length > 0) {
    await deleteJobsByIds(
      request.payload,
      completedJobs.docs.map((job) => job.id),
    );
  }
}

/**
 * Recovers stale manually-triggered or on-demand jobs that got stuck with `processing: true`
 * because a worker process crashed, restarted, or was killed.
 *
 * It resets `processing: false` so that the job can either be retried
 * by the runner (if attempts remaining) or marked as failed.
 */
export async function recoverStaleJobs(
  request: PayloadRequest,
  maxAgeMinutes: number = 60, // 1 hour default
): Promise<void> {
  const cutoffDate = new Date();
  cutoffDate.setMinutes(cutoffDate.getMinutes() - maxAgeMinutes);
  const cutoffIso = cutoffDate.toISOString();

  const staleJobs = await request.payload.find({
    collection: 'payload-jobs',
    where: {
      and: [
        { processing: { equals: true } },
        { completedAt: { exists: false } },
        { updatedAt: { less_than: cutoffIso } },
      ],
    },
    limit: 100,
    pagination: false,
    depth: 0,
  });

  if (staleJobs.docs.length === 0) return;

  const activeWorkerJobIds = await getActiveWorkerJobIds(request.payload);
  const actuallyStaleJobs = staleJobs.docs.filter((job) => !activeWorkerJobIds.has(job.id));

  if (actuallyStaleJobs.length > 0) {
    request.payload.logger.warn(
      `Found ${actuallyStaleJobs.length} stuck processing job(s) older than ${maxAgeMinutes} minutes. Recovering...`,
    );
    for (const staleJob of actuallyStaleJobs) {
      const taskSlug = staleJob.taskSlug;
      const tasksConfig = request.payload.config.jobs.tasks ?? [];
      const taskConfig = tasksConfig.find((t) => t.slug === taskSlug);
      const maxRetries =
        taskConfig && typeof taskConfig.retries === 'number' ? taskConfig.retries : 3;
      const totalTried = typeof staleJob.totalTried === 'number' ? staleJob.totalTried : 0;
      const alreadyFailed = staleJob.hasError === true;
      const hasExceededAttempts = !alreadyFailed && totalTried > maxRetries;

      const updateData: Record<string, unknown> = {
        processing: false,
      };

      if (hasExceededAttempts) {
        // Leave `completedAt` unset to match Payload's own failure records: `hasError` keeps
        // `runJobs` from retrying it, and `error` excludes it from
        // `countRunnableOrActiveJobsForQueue`. `error` is a JSON field, so write an object.
        updateData['hasError'] = true;
        updateData['error'] = {
          message: 'Job aborted: worker process terminated and retry limit exceeded.',
        };
      }

      const updated = await request.payload.update({
        collection: 'payload-jobs',
        where: {
          and: [
            { id: { equals: staleJob.id } },
            { processing: { equals: true } },
            { completedAt: { exists: false } },
            { updatedAt: { less_than: cutoffIso } },
          ],
        },
        data: updateData,
        depth: 0,
      });

      if (updated.errors.length > 0) {
        request.payload.logger.error(
          { errors: updated.errors },
          `Failed to recover stuck job ID ${staleJob.id} (task: ${staleJob.taskSlug})`,
        );
      }

      if (updated.docs.length > 0) {
        let status = 'Reset for Retry';
        if (alreadyFailed) status = 'Cleared Stuck Flag';
        else if (hasExceededAttempts) status = 'Marked Failed';
        request.payload.logger.info(
          `Recovered stuck job ID ${staleJob.id} (task: ${staleJob.taskSlug}). Status: ${status}`,
        );
      }
    }
  }
}
