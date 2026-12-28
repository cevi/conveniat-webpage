import { redis } from '@/lib/db/redis';
import { defineCounter } from '@/lib/telemetry/metrics';
import type { PayloadRequest } from 'payload';

/*
A request without a valid MCP key has nobody behind it, and anybody can send any number of them.
The audit log deletes nothing for two years, so such a request adds no entry of its own: it is
counted, and `recordRefusedMcpRequestsTask` writes the numbers into one entry an hour.
*/

/** The requests refused since the last entry; in Redis, because every replica refuses some. */
const REFUSED_KEY = 'mcp:refused-requests';

const refusedCounter = defineCounter<{ reason: 'missing' | 'wrong' }>({
  scope: 'mcp',
  name: 'mcp_requests_refused_total',
  description: 'MCP requests answered with 401, because their key was missing or wrong',
});

export interface RefusedRequests {
  /** requests without a key */
  missing: number;
  /** requests with a key that does not exist, or no longer */
  wrong: number;
}

const isUnauthorized = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'status' in error && error.status === 401;

/**
 * Looks up the key of a request and counts the request when there is no valid one.
 *
 * @param request - the MCP request
 * @param findKey - the lookup, which throws a 401 for a missing or wrong key
 * @returns what the lookup returned
 */
export const countIfRefused = async <T>(
  { headers }: Pick<PayloadRequest, 'headers'>,
  findKey: () => Promise<T>,
): Promise<T> => {
  try {
    return await findKey();
  } catch (error: unknown) {
    if (isUnauthorized(error)) {
      const hasKey = headers.get('Authorization')?.startsWith('Bearer ') === true;
      const reason = hasKey ? 'wrong' : 'missing';
      refusedCounter.add(1, { reason });
      // without Redis the entry misses this one, and the metric still has it
      await redis.hincrby(REFUSED_KEY, reason, 1).catch(() => {});
    }
    throw error;
  }
};

/** How many requests were refused since they were last settled. */
export const getRefusedRequests = async (): Promise<RefusedRequests> => {
  const { missing, wrong } = await redis.hgetall(REFUSED_KEY);
  return { missing: Number(missing ?? 0), wrong: Number(wrong ?? 0) };
};

/** Takes away what is in the audit log now, and keeps what was refused in the meantime. */
export const settleRefusedRequests = async ({ missing, wrong }: RefusedRequests): Promise<void> => {
  await redis.hincrby(REFUSED_KEY, 'missing', -missing);
  await redis.hincrby(REFUSED_KEY, 'wrong', -wrong);
};
