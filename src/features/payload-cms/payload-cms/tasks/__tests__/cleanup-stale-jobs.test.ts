jest.mock('payload', () => ({ countRunnableOrActiveJobsForQueue: jest.fn().mockResolvedValue(0) }));

import {
  cleanupCompletedScheduledJobs,
  cleanupStaleScheduledJobs,
  MAX_RETAINED_FAILED_SCHEDULED_JOBS,
  pruneFailedScheduledJobs,
  recoverStaleJobs,
} from '@/features/payload-cms/payload-cms/tasks/cleanup-stale-jobs';
import { runDailyBillingTask } from '@/features/payload-cms/payload-cms/tasks/run-daily-billing';
import type { PayloadRequest, Where } from 'payload';

interface JobDocument {
  id: string;
  taskSlug?: string;
  completedAt?: string | null;
  hasError?: boolean;
  error?: unknown;
  processing?: boolean;
  totalTried?: number;
  createdAt: string;
  updatedAt?: string;
  waitUntil?: string | null;
  meta?: { scheduled?: boolean };
}

interface WorkerDocument {
  id: string;
  lastHeartbeat: string;
  activeJobId?: string | null;
  activeJobIds?: { jobId: string }[];
}

interface TaskRetryConfig {
  slug: string;
  retries?: number;
}

interface OperationError {
  id: string;
  message: string;
}

const getNestedValue = (record: Record<string, unknown>, path: string): unknown => {
  let current: unknown = record;
  for (const segment of path.split('.')) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
};

const matchesOperator = (value: unknown, operator: string, operand: unknown): boolean => {
  switch (operator) {
    case 'equals': {
      return value === operand;
    }
    case 'not_equals': {
      return value !== operand;
    }
    case 'exists': {
      const exists = value !== undefined && value !== null;
      return operand === true ? exists : !exists;
    }
    case 'less_than': {
      return typeof value === 'string' && typeof operand === 'string' && value < operand;
    }
    case 'greater_than': {
      return typeof value === 'string' && typeof operand === 'string' && value > operand;
    }
    case 'in': {
      return Array.isArray(operand) && operand.includes(value);
    }
    default: {
      throw new Error(`Unsupported query operator in test store: ${operator}`);
    }
  }
};

const matchesWhere = (record: Record<string, unknown>, where: Where | undefined): boolean => {
  if (!where) return true;
  if ('and' in where && Array.isArray(where.and)) {
    return where.and.every((clause) => matchesWhere(record, clause));
  }
  if ('or' in where && Array.isArray(where.or)) {
    return where.or.some((clause) => matchesWhere(record, clause));
  }
  return Object.entries(where).every(([fieldPath, condition]) => {
    const value = getNestedValue(record, fieldPath);
    if (typeof condition !== 'object') return false;
    return Object.entries(condition as Record<string, unknown>).every(([operator, operand]) =>
      matchesOperator(value, operator, operand),
    );
  });
};

const toSortableString = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : '';

const sortDocuments = <T extends Record<string, unknown>>(
  documents: T[],
  sort: string | string[] | undefined,
): T[] => {
  if (sort === undefined) return [...documents];
  const fields = Array.isArray(sort) ? sort : [sort];
  return [...documents].sort((a, b) => {
    for (const field of fields) {
      const descending = field.startsWith('-');
      const key = descending ? field.slice(1) : field;
      const left = toSortableString(getNestedValue(a, key));
      const right = toSortableString(getNestedValue(b, key));
      if (left !== right) {
        return descending ? right.localeCompare(left) : left.localeCompare(right);
      }
    }
    return 0;
  });
};

/**
 * Mirrors Payload's `json` field beforeChange validator (`JSON.parse` on string values) so the
 * test store catches invalid writes like plain sentences on `payload-jobs.error`.
 */
const validateJobUpdate = (data: Record<string, unknown>): string | undefined => {
  if ('error' in data && typeof data['error'] === 'string') {
    try {
      JSON.parse(data['error']);
    } catch {
      return 'ValidationError: error must be valid JSON';
    }
  }
  return undefined;
};

/**
 * In-memory Payload jobs + workers store that evaluates Payload `where`, `sort`, `page`,
 * `limit`, JSON field validation, and bulk-operation `errors` so tests verify observable
 * database outcomes rather than mock call shapes.
 */
const createStore = (options?: {
  jobs?: JobDocument[];
  workers?: WorkerDocument[];
  tasks?: TaskRetryConfig[];
  failDeleteIds?: Set<string>;
  failUpdateIds?: Set<string>;
}): {
  jobs: JobDocument[];
  req: PayloadRequest;
  logger: { info: jest.Mock; warn: jest.Mock; error: jest.Mock; debug: jest.Mock };
} => {
  const jobs: JobDocument[] = [...(options?.jobs ?? [])];
  const workers: WorkerDocument[] = [...(options?.workers ?? [])];
  const tasks: TaskRetryConfig[] = [...(options?.tasks ?? [])];
  const failDeleteIds = options?.failDeleteIds ?? new Set<string>();
  const failUpdateIds = options?.failUpdateIds ?? new Set<string>();
  const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() };

  const collectionRows = (collection: string): Record<string, unknown>[] => {
    if (collection === 'payload-jobs') return jobs as unknown as Record<string, unknown>[];
    if (collection === 'payload-workers') return workers as unknown as Record<string, unknown>[];
    return [];
  };

  const payload = {
    logger,
    config: { jobs: { tasks } },
    find: ({
      collection,
      where,
      sort,
      page = 1,
      limit = 10,
      pagination = true,
    }: {
      collection: string;
      where?: Where;
      sort?: string | string[];
      page?: number;
      limit?: number;
      pagination?: boolean;
    }): Promise<{ docs: Record<string, unknown>[] }> => {
      const source = collectionRows(collection);
      const filtered = sortDocuments(
        source.filter((document_) => matchesWhere(document_, where)),
        sort,
      );
      if (limit === 0) return Promise.resolve({ docs: filtered });
      const start = pagination ? (page - 1) * limit : 0;
      return Promise.resolve({ docs: filtered.slice(start, start + limit) });
    },
    delete: ({
      collection,
      id,
      where,
    }: {
      collection: string;
      id?: string;
      where?: Where;
    }): Promise<{ docs: JobDocument[]; errors: OperationError[] }> => {
      if (collection !== 'payload-jobs') return Promise.resolve({ docs: [], errors: [] });
      if (id !== undefined) {
        const index = jobs.findIndex((job) => job.id === id);
        if (index === -1) return Promise.reject(new Error(`Not Found: ${id}`));
        const [removed] = jobs.splice(index, 1);
        return Promise.resolve({ docs: removed ? [removed] : [], errors: [] });
      }
      const deleted: JobDocument[] = [];
      const errors: OperationError[] = [];
      for (let index = jobs.length - 1; index >= 0; index -= 1) {
        const candidate = jobs[index];
        if (candidate && matchesWhere(candidate as unknown as Record<string, unknown>, where)) {
          if (failDeleteIds.has(candidate.id)) {
            errors.push({ id: candidate.id, message: 'Simulated delete failure' });
            continue;
          }
          deleted.push(candidate);
          jobs.splice(index, 1);
        }
      }
      return Promise.resolve({ docs: deleted, errors });
    },
    update: ({
      collection,
      id,
      where,
      data,
    }: {
      collection: string;
      id?: string;
      where?: Where;
      data: Record<string, unknown>;
    }): Promise<{ docs: JobDocument[]; errors: OperationError[] }> => {
      if (collection !== 'payload-jobs') return Promise.resolve({ docs: [], errors: [] });
      const validationError = validateJobUpdate(data);
      if (id !== undefined) {
        const target = jobs.find((job) => job.id === id);
        if (!target) return Promise.reject(new Error(`Not Found: ${id}`));
        if (validationError !== undefined) return Promise.reject(new Error(validationError));
        Object.assign(target, data);
        return Promise.resolve({ docs: [target], errors: [] });
      }
      const updated: JobDocument[] = [];
      const errors: OperationError[] = [];
      for (const job of jobs) {
        if (matchesWhere(job as unknown as Record<string, unknown>, where)) {
          if (validationError !== undefined) {
            errors.push({ id: job.id, message: validationError });
            continue;
          }
          if (failUpdateIds.has(job.id)) {
            errors.push({ id: job.id, message: 'Simulated update failure' });
            continue;
          }
          Object.assign(job, data);
          updated.push(job);
        }
      }
      return Promise.resolve({ docs: updated, errors });
    },
  };

  return {
    jobs,
    req: { payload } as unknown as PayloadRequest,
    logger,
  };
};

const minutesAgo = (minutes: number): string =>
  new Date(Date.now() - minutes * 60_000).toISOString();
const minutesFromNow = (minutes: number): string =>
  new Date(Date.now() + minutes * 60_000).toISOString();

describe('cleanupStaleScheduledJobs', () => {
  it('keeps permanently failed scheduled jobs with their error record past the stale threshold', async () => {
    const { jobs, req } = createStore({
      jobs: [
        {
          id: 'failed-1',
          taskSlug: 'syncFunktionen',
          hasError: true,
          error: { name: 'Error', message: 'No browser cookie found' },
          processing: false,
          createdAt: minutesAgo(120),
          waitUntil: minutesAgo(120),
          meta: { scheduled: true },
        },
        {
          id: 'orphan-1',
          taskSlug: 'syncFunktionen',
          hasError: false,
          processing: true,
          createdAt: minutesAgo(120),
          waitUntil: minutesAgo(120),
          meta: { scheduled: true },
        },
      ],
    });

    await cleanupStaleScheduledJobs(req, 'syncFunktionen', 60);

    expect(jobs.map((job) => job.id)).toEqual(['failed-1']);
    expect(jobs[0]?.error).toEqual({ name: 'Error', message: 'No browser cookie found' });
  });

  it('removes a corrupted job marked hasError without an error payload so scheduling is not blocked', async () => {
    const { jobs, req } = createStore({
      jobs: [
        {
          id: 'broken-no-error-payload',
          taskSlug: 'drainEmailOutbox',
          hasError: true,
          processing: false,
          createdAt: minutesAgo(30),
          waitUntil: minutesAgo(30),
          meta: { scheduled: true },
        },
      ],
    });

    await cleanupStaleScheduledJobs(req, 'drainEmailOutbox', 10);

    expect(jobs).toEqual([]);
  });

  it('keeps completed syncParticipants runs while cleaning orphans and keeping failed runs', async () => {
    const { jobs, req } = createStore({
      jobs: [
        {
          id: 'sync-completed',
          taskSlug: 'syncParticipants',
          completedAt: minutesAgo(240),
          hasError: false,
          processing: false,
          createdAt: minutesAgo(250),
          waitUntil: minutesAgo(250),
          meta: { scheduled: true },
        },
        {
          id: 'sync-failed',
          taskSlug: 'syncParticipants',
          hasError: true,
          error: { message: 'Session expired' },
          processing: false,
          createdAt: minutesAgo(240),
          waitUntil: minutesAgo(240),
          meta: { scheduled: true },
        },
        {
          id: 'sync-orphan',
          taskSlug: 'syncParticipants',
          hasError: false,
          processing: true,
          createdAt: minutesAgo(240),
          waitUntil: minutesAgo(240),
          meta: { scheduled: true },
        },
      ],
    });

    await cleanupStaleScheduledJobs(req, 'syncParticipants', 180);

    expect(jobs.map((job) => job.id)).toEqual(['sync-completed', 'sync-failed']);
  });

  it('never deletes a job claimed by an active worker', async () => {
    const { jobs, req } = createStore({
      jobs: [
        {
          id: 'live-multi',
          taskSlug: 'syncParticipants',
          hasError: false,
          processing: true,
          createdAt: minutesAgo(240),
          waitUntil: minutesAgo(240),
          meta: { scheduled: true },
        },
        {
          id: 'live-legacy',
          taskSlug: 'syncParticipants',
          hasError: false,
          processing: true,
          createdAt: minutesAgo(240),
          waitUntil: minutesAgo(240),
          meta: { scheduled: true },
        },
        {
          id: 'dead-worker-job',
          taskSlug: 'syncParticipants',
          hasError: false,
          processing: true,
          createdAt: minutesAgo(240),
          waitUntil: minutesAgo(240),
          meta: { scheduled: true },
        },
      ],
      workers: [
        {
          id: 'worker-live',
          lastHeartbeat: minutesAgo(0.5),
          activeJobIds: [{ jobId: 'live-multi' }],
          activeJobId: 'live-legacy',
        },
        {
          id: 'worker-dead',
          lastHeartbeat: minutesAgo(10),
          activeJobIds: [{ jobId: 'dead-worker-job' }],
        },
      ],
    });

    await cleanupStaleScheduledJobs(req, 'syncParticipants', 180);

    expect(jobs.map((job) => job.id)).toEqual(['live-multi', 'live-legacy']);
  });

  it('keeps jobs with retries left while their backoff waitUntil is ahead, and cleans them if orphaned past the threshold', async () => {
    const { jobs, req } = createStore({
      jobs: [
        {
          id: 'retrying-soon',
          taskSlug: 'publishScheduledAnnouncements',
          hasError: false,
          processing: false,
          totalTried: 1,
          createdAt: minutesAgo(30),
          waitUntil: minutesFromNow(5),
          meta: { scheduled: true },
        },
        {
          id: 'abandoned-retry',
          taskSlug: 'publishScheduledAnnouncements',
          hasError: false,
          processing: false,
          totalTried: 1,
          createdAt: minutesAgo(30),
          waitUntil: minutesAgo(20),
          meta: { scheduled: true },
        },
      ],
    });

    await cleanupStaleScheduledJobs(req, 'publishScheduledAnnouncements', 5);

    expect(jobs.map((job) => job.id)).toEqual(['retrying-soon']);
  });

  it('bounds retained failed scheduled jobs to the newest 50 per task without touching other tasks or manual jobs', async () => {
    const failedScheduled: JobDocument[] = Array.from({ length: 55 }, (_, index) => ({
      id: `fail-${String(index + 1).padStart(3, '0')}`,
      taskSlug: 'drainEmailOutbox',
      hasError: true,
      error: { message: `SMTP outage #${index + 1}` },
      processing: false,
      createdAt: minutesAgo(200 - index),
      waitUntil: minutesAgo(200 - index),
      meta: { scheduled: true },
    }));

    const { jobs, req } = createStore({
      jobs: [
        ...failedScheduled,
        {
          id: 'other-task-failed',
          taskSlug: 'drainPushQueue',
          hasError: true,
          error: { message: 'Push outage' },
          processing: false,
          createdAt: minutesAgo(500),
          meta: { scheduled: true },
        },
        {
          id: 'manual-failed',
          taskSlug: 'drainEmailOutbox',
          hasError: true,
          error: { message: 'Manual run failed' },
          processing: false,
          createdAt: minutesAgo(500),
        },
      ],
    });

    await cleanupStaleScheduledJobs(req, 'drainEmailOutbox', 10);

    const remainingOutboxScheduled = jobs.filter(
      (job) => job.taskSlug === 'drainEmailOutbox' && job.meta?.scheduled === true,
    );
    expect(remainingOutboxScheduled).toHaveLength(MAX_RETAINED_FAILED_SCHEDULED_JOBS);
    expect(remainingOutboxScheduled.map((job) => job.id)).not.toContain('fail-001');
    expect(remainingOutboxScheduled.map((job) => job.id)).not.toContain('fail-005');
    expect(remainingOutboxScheduled.map((job) => job.id)).toContain('fail-006');
    expect(remainingOutboxScheduled.map((job) => job.id)).toContain('fail-055');
    expect(jobs.map((job) => job.id)).toContain('other-task-failed');
    expect(jobs.map((job) => job.id)).toContain('manual-failed');
  });

  it('drains a backlog larger than 150 in batches of 100 down to 50', async () => {
    const backlog: JobDocument[] = Array.from({ length: 175 }, (_, index) => ({
      id: `backlog-${String(index + 1).padStart(3, '0')}`,
      taskSlug: 'drainPushQueue',
      hasError: true,
      error: { message: `outage #${index + 1}` },
      processing: false,
      createdAt: minutesAgo(300 - index),
      meta: { scheduled: true },
    }));
    const { jobs, req } = createStore({ jobs: backlog });

    await pruneFailedScheduledJobs(req, 'drainPushQueue');
    expect(jobs).toHaveLength(75);

    await pruneFailedScheduledJobs(req, 'drainPushQueue');
    expect(jobs).toHaveLength(50);
    expect(jobs.map((job) => job.id)).toContain('backlog-175');
    expect(jobs.map((job) => job.id)).not.toContain('backlog-125');
  });

  it('prunes all failed scheduled jobs when maxRetained is 0 and breaks equal createdAt ties by id', async () => {
    const sameTimestamp = minutesAgo(30);
    const { jobs, req } = createStore({
      jobs: [
        {
          id: 'job-001',
          taskSlug: 'syncFunktionen',
          hasError: true,
          error: { message: 'e1' },
          processing: false,
          createdAt: sameTimestamp,
          meta: { scheduled: true },
        },
        {
          id: 'job-002',
          taskSlug: 'syncFunktionen',
          hasError: true,
          error: { message: 'e2' },
          processing: false,
          createdAt: sameTimestamp,
          meta: { scheduled: true },
        },
        {
          id: 'job-003',
          taskSlug: 'syncFunktionen',
          hasError: true,
          error: { message: 'e3' },
          processing: false,
          createdAt: sameTimestamp,
          meta: { scheduled: true },
        },
      ],
    });

    await pruneFailedScheduledJobs(req, 'syncFunktionen', 2);
    expect(jobs.map((job) => job.id)).toEqual(['job-002', 'job-003']);

    await pruneFailedScheduledJobs(req, 'syncFunktionen', 0);
    expect(jobs).toEqual([]);
  });

  it('does not prune a retained failed job while it is being manually rerun or held by a live worker', async () => {
    const { jobs, req } = createStore({
      jobs: [
        {
          id: 'fail-newest',
          taskSlug: 'syncFunktionen',
          hasError: true,
          error: { message: 'latest' },
          processing: false,
          createdAt: minutesAgo(10),
          meta: { scheduled: true },
        },
        {
          id: 'fail-rerunning',
          taskSlug: 'syncFunktionen',
          hasError: true,
          error: { message: 'older but rerunning' },
          processing: true,
          createdAt: minutesAgo(20),
          meta: { scheduled: true },
        },
        {
          id: 'fail-worker-held',
          taskSlug: 'syncFunktionen',
          hasError: true,
          error: { message: 'older but claimed by worker' },
          processing: false,
          createdAt: minutesAgo(30),
          meta: { scheduled: true },
        },
        {
          id: 'fail-prunable',
          taskSlug: 'syncFunktionen',
          hasError: true,
          error: { message: 'oldest' },
          processing: false,
          createdAt: minutesAgo(40),
          meta: { scheduled: true },
        },
      ],
      workers: [
        {
          id: 'worker-1',
          lastHeartbeat: minutesAgo(0.5),
          activeJobIds: [{ jobId: 'fail-worker-held' }],
        },
      ],
    });

    await pruneFailedScheduledJobs(req, 'syncFunktionen', 1);

    expect(jobs.map((job) => job.id)).toEqual([
      'fail-newest',
      'fail-rerunning',
      'fail-worker-held',
    ]);
  });

  it('logs bulk delete errors instead of dropping them silently', async () => {
    const { jobs, req, logger } = createStore({
      jobs: [
        {
          id: 'orphan-undeletable',
          taskSlug: 'drainEmailOutbox',
          hasError: false,
          processing: false,
          createdAt: minutesAgo(30),
          waitUntil: minutesAgo(30),
          meta: { scheduled: true },
        },
      ],
      failDeleteIds: new Set(['orphan-undeletable']),
    });

    await cleanupStaleScheduledJobs(req, 'drainEmailOutbox', 10);

    expect(jobs.map((job) => job.id)).toEqual(['orphan-undeletable']);
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({
        errors: [{ id: 'orphan-undeletable', message: 'Simulated delete failure' }],
      }),
      expect.stringContaining('Failed to delete'),
    );
  });
});

describe('cleanupCompletedScheduledJobs', () => {
  it('deletes successful completed scheduled jobs but keeps failed jobs even if completedAt is set', async () => {
    const { jobs, req } = createStore({
      jobs: [
        {
          id: 'succeeded-scheduled',
          taskSlug: 'fetchSmtpBounces',
          completedAt: minutesAgo(5),
          hasError: false,
          processing: false,
          createdAt: minutesAgo(10),
          meta: { scheduled: true },
        },
        {
          id: 'failed-with-completedAt',
          taskSlug: 'fetchSmtpBounces',
          completedAt: minutesAgo(5),
          hasError: true,
          error: { message: 'Job aborted: worker process terminated and retry limit exceeded.' },
          processing: false,
          createdAt: minutesAgo(10),
          meta: { scheduled: true },
        },
        {
          id: 'succeeded-manual',
          taskSlug: 'fetchSmtpBounces',
          completedAt: minutesAgo(5),
          hasError: false,
          processing: false,
          createdAt: minutesAgo(10),
        },
        {
          id: 'succeeded-rerunning',
          taskSlug: 'fetchSmtpBounces',
          completedAt: minutesAgo(5),
          hasError: false,
          processing: true,
          createdAt: minutesAgo(10),
          meta: { scheduled: true },
        },
      ],
    });

    await cleanupCompletedScheduledJobs(req, 'fetchSmtpBounces');

    expect(jobs.map((job) => job.id)).toEqual([
      'failed-with-completedAt',
      'succeeded-manual',
      'succeeded-rerunning',
    ]);
  });
});

describe('recoverStaleJobs', () => {
  it('marks an exhausted stuck job as failed with a JSON object error and no completedAt so later cleanups keep it', async () => {
    const { jobs, req, logger } = createStore({
      jobs: [
        {
          id: 'stuck-exhausted',
          taskSlug: 'extractPdfPages',
          processing: true,
          hasError: false,
          totalTried: 4,
          createdAt: minutesAgo(45),
          updatedAt: minutesAgo(30),
          waitUntil: minutesAgo(45),
          meta: { scheduled: true },
        },
        {
          id: 'stuck-retryable',
          taskSlug: 'extractPdfPages',
          processing: true,
          hasError: false,
          totalTried: 1,
          createdAt: minutesAgo(45),
          updatedAt: minutesAgo(30),
        },
      ],
      tasks: [{ slug: 'extractPdfPages', retries: 3 }],
    });

    await recoverStaleJobs(req, 15);
    await cleanupCompletedScheduledJobs(req, 'extractPdfPages');
    await cleanupStaleScheduledJobs(req, 'extractPdfPages', 15);

    const exhausted = jobs.find((job) => job.id === 'stuck-exhausted');
    expect(exhausted).toBeDefined();
    expect(exhausted?.processing).toBe(false);
    expect(exhausted?.hasError).toBe(true);
    expect(exhausted?.error).toEqual({
      message: 'Job aborted: worker process terminated and retry limit exceeded.',
    });
    expect(exhausted?.completedAt).toBeUndefined();
    expect(logger.error).not.toHaveBeenCalled();

    const retryable = jobs.find((job) => job.id === 'stuck-retryable');
    expect(retryable?.processing).toBe(false);
    expect(retryable?.hasError).toBe(false);
  });

  it('only clears processing on a crashed rerun of an already-failed job, preserving its original error', async () => {
    const originalError = { name: 'Error', message: 'Original failure from Cevi.DB' };
    const { jobs, req, logger } = createStore({
      jobs: [
        {
          id: 'crashed-rerun',
          taskSlug: 'syncFunktionen',
          processing: true,
          hasError: true,
          error: originalError,
          totalTried: 1,
          createdAt: minutesAgo(90),
          updatedAt: minutesAgo(30),
          meta: { scheduled: true },
        },
      ],
      tasks: [{ slug: 'syncFunktionen', retries: 0 }],
    });

    await recoverStaleJobs(req, 15);

    const recovered = jobs.find((job) => job.id === 'crashed-rerun');
    expect(recovered?.processing).toBe(false);
    expect(recovered?.hasError).toBe(true);
    expect(recovered?.error).toEqual(originalError);
    expect(logger.info).toHaveBeenCalledWith(expect.stringContaining('Cleared Stuck Flag'));
  });

  it('logs recovery update errors instead of swallowing them', async () => {
    const { req, logger } = createStore({
      jobs: [
        {
          id: 'stuck-write-fails',
          taskSlug: 'extractPdfPages',
          processing: true,
          hasError: false,
          totalTried: 4,
          createdAt: minutesAgo(45),
          updatedAt: minutesAgo(30),
        },
      ],
      tasks: [{ slug: 'extractPdfPages', retries: 3 }],
      failUpdateIds: new Set(['stuck-write-fails']),
    });

    await recoverStaleJobs(req, 15);

    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({
        errors: [{ id: 'stuck-write-fails', message: 'Simulated update failure' }],
      }),
      expect.stringContaining('Failed to recover stuck job ID stuck-write-fails'),
    );
  });
});

describe('runDailyBilling beforeSchedule wiring', () => {
  it('cleans completed runs and prunes failed scheduled runs past the retention cap', async () => {
    const failedRuns: JobDocument[] = Array.from({ length: 52 }, (_, index) => ({
      id: `daily-fail-${String(index + 1).padStart(3, '0')}`,
      taskSlug: 'runDailyBilling',
      hasError: true,
      error: { message: `failure #${index + 1}` },
      processing: false,
      createdAt: minutesAgo(200 - index),
      meta: { scheduled: true },
    }));
    const { jobs, req } = createStore({
      jobs: [
        ...failedRuns,
        {
          id: 'daily-ok',
          taskSlug: 'runDailyBilling',
          completedAt: minutesAgo(5),
          hasError: false,
          processing: false,
          createdAt: minutesAgo(10),
          meta: { scheduled: true },
        },
      ],
    });

    const beforeSchedule = runDailyBillingTask.schedule?.[0]?.hooks?.beforeSchedule;
    expect(beforeSchedule).toBeDefined();

    await beforeSchedule?.({
      queueable: { scheduleConfig: { queue: 'default' }, waitUntil: new Date() },
      req,
    } as unknown as Parameters<NonNullable<typeof beforeSchedule>>[0]);

    expect(jobs).toHaveLength(MAX_RETAINED_FAILED_SCHEDULED_JOBS);
    expect(jobs.map((job) => job.id)).not.toContain('daily-ok');
    expect(jobs.map((job) => job.id)).not.toContain('daily-fail-001');
    expect(jobs.map((job) => job.id)).not.toContain('daily-fail-002');
    expect(jobs.map((job) => job.id)).toContain('daily-fail-052');
  });
});

describe('concurrent cleanup across replicas', () => {
  it('succeeds without throwing when two replicas clean up and recover the same jobs at once', async () => {
    const { jobs, req } = createStore({
      jobs: [
        {
          id: 'orphan-race',
          taskSlug: 'drainPushQueue',
          hasError: false,
          processing: false,
          createdAt: minutesAgo(30),
          waitUntil: minutesAgo(30),
          meta: { scheduled: true },
        },
        {
          id: 'completed-race',
          taskSlug: 'drainPushQueue',
          completedAt: minutesAgo(5),
          hasError: false,
          processing: false,
          createdAt: minutesAgo(10),
          meta: { scheduled: true },
        },
        {
          id: 'failed-keep',
          taskSlug: 'drainPushQueue',
          hasError: true,
          error: { message: 'recent failure' },
          processing: false,
          createdAt: minutesAgo(20),
          waitUntil: minutesAgo(20),
          meta: { scheduled: true },
        },
        {
          id: 'failed-prune',
          taskSlug: 'drainPushQueue',
          hasError: true,
          error: { message: 'older failure' },
          processing: false,
          createdAt: minutesAgo(40),
          waitUntil: minutesAgo(40),
          meta: { scheduled: true },
        },
        {
          id: 'stuck-race',
          taskSlug: 'extractPdfPages',
          hasError: false,
          processing: true,
          totalTried: 4,
          createdAt: minutesAgo(90),
          updatedAt: minutesAgo(90),
        },
      ],
      tasks: [{ slug: 'extractPdfPages', retries: 3 }],
    });

    await expect(
      Promise.all([
        cleanupCompletedScheduledJobs(req, 'drainPushQueue'),
        cleanupCompletedScheduledJobs(req, 'drainPushQueue'),
        cleanupStaleScheduledJobs(req, 'drainPushQueue', 10),
        cleanupStaleScheduledJobs(req, 'drainPushQueue', 10),
        pruneFailedScheduledJobs(req, 'drainPushQueue', 1),
        pruneFailedScheduledJobs(req, 'drainPushQueue', 1),
        recoverStaleJobs(req, 15),
        recoverStaleJobs(req, 15),
      ]),
    ).resolves.toBeDefined();

    expect(jobs.map((job) => job.id).toSorted()).toEqual(['failed-keep', 'stuck-race']);
    const stuckRace = jobs.find((job) => job.id === 'stuck-race');
    expect(stuckRace?.hasError).toBe(true);
    expect(stuckRace?.error).toEqual({
      message: 'Job aborted: worker process terminated and retry limit exceeded.',
    });
    expect(stuckRace?.completedAt).toBeUndefined();
  });
});
