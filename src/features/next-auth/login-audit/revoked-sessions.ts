import { environmentVariables } from '@/config/environment-variables';
import { redis } from '@/lib/db/redis';
import { createLogger } from '@/utils/server-logger';

const logger = createLogger('login-audit');

const KEY_PREFIX = 'auth:revoked-session:';
const ENDED_KEY_PREFIX = 'auth:revoked-session-ended:';

/** A session cookie lives this long after its last refresh, so a revocation needs no longer. */
const REVOCATION_SECONDS = environmentVariables.CEVI_DB_REFRESH_TOKEN_LIFETIME_DAYS * 24 * 60 * 60;

/**
 * How long a session counts as not revoked once Redis said so. The `jwt` callback runs several
 * times per request, so this keeps it at one Redis read per session and minute on a replica, and
 * a revoked session ends at most this late.
 */
const CHECK_INTERVAL_MS = 60 * 1000;

/** Sessions found not revoked, and when; pruned as it grows, so it stays a few thousand at most. */
const checkedAt = new Map<string, number>();

/** Ends a session at its next request, on every replica. */
export const revokeSession = async (sessionId: string): Promise<void> => {
  await redis.set(`${KEY_PREFIX}${sessionId}`, '1', 'EX', REVOCATION_SECONDS);
  checkedAt.delete(sessionId);
};

const prune = (now: number): void => {
  if (checkedAt.size < 5000) return;
  for (const [sessionId, time] of checkedAt) {
    if (now - time >= CHECK_INTERVAL_MS) checkedAt.delete(sessionId);
  }
};

/**
 * Whether a session was revoked. A Redis that cannot answer keeps the session: a revocation is
 * rare, and Redis being away must not sign anybody out.
 *
 * @param options.isAskedAgain - asks Redis even if it answered within the last minute, for a
 *   session that may have been revoked on another replica just now
 */
export const isSessionRevoked = async (
  sessionId?: string,
  { isAskedAgain = false }: { isAskedAgain?: boolean } = {},
): Promise<boolean> => {
  if (sessionId === undefined) return false;
  const now = Date.now();
  const lastCheck = checkedAt.get(sessionId);
  if (!isAskedAgain && lastCheck !== undefined && now - lastCheck < CHECK_INTERVAL_MS) return false;
  try {
    const isRevoked = (await redis.exists(`${KEY_PREFIX}${sessionId}`)) === 1;
    if (!isRevoked) {
      prune(now);
      checkedAt.set(sessionId, now);
    }
    return isRevoked;
  } catch (error: unknown) {
    logger.debug('Could not check whether a session was revoked', {
      error,
      'auth.session_id': sessionId,
    });
    return false;
  }
};

/**
 * Whether this is the first request of a revoked session, the one that revokes its refresh token
 * at Cevi.DB. A client that ignores the cleared cookie keeps sending it, and each request must not
 * call Cevi.DB again. A Redis that cannot answer counts as the first.
 */
export const isFirstEndOfRevokedSession = async (sessionId: string): Promise<boolean> => {
  try {
    return (
      (await redis.set(`${ENDED_KEY_PREFIX}${sessionId}`, '1', 'EX', REVOCATION_SECONDS, 'NX')) ===
      'OK'
    );
  } catch {
    return true;
  }
};
