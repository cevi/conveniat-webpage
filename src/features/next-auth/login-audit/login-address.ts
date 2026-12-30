import { TOKEN_LIFETIME_SECONDS } from '@/features/next-auth/login-audit/login-report-token';
import { redis } from '@/lib/db/redis';
import { createLogger } from '@/utils/server-logger';

const logger = createLogger('login-audit');

const KEY_PREFIX = 'login-report:address:';

/**
 * Keeps the IP address of a notified login for as long as the link of its notice works, so that
 * the page of the link can show it. The audit log keeps only its hash; this copy expires.
 */
export const rememberLoginAddress = async (
  loginEventId: string,
  address: string,
): Promise<void> => {
  await redis
    .set(`${KEY_PREFIX}${loginEventId}`, address, 'EX', TOKEN_LIFETIME_SECONDS)
    .catch((error: unknown) => {
      logger.warn('Could not keep the address of a login for its report page', { error });
    });
};

/** The IP address of a notified login, while its link works; undefined when it is gone. */
export const recallLoginAddress = async (loginEventId: string): Promise<string | undefined> => {
  const address = await redis.get(`${KEY_PREFIX}${loginEventId}`).catch((): null => null);
  return address ?? undefined;
};
