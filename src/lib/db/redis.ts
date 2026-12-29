import { environmentVariables as env } from '@/config/environment-variables';
import { createLogger } from '@/utils/server-logger';
import Redis from 'ioredis';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';

const logger = createLogger('redis');

const globalForRedis = globalThis as unknown as { redis: Redis | undefined };

const isBuild =
  // eslint-disable-next-line n/no-process-env
  process.env['NEXT_PHASE'] === PHASE_PRODUCTION_BUILD ||
  // eslint-disable-next-line n/no-process-env
  process.env['NEXT_PHASE'] === 'phase-production-build';

/**
 * How long a command may take before ioredis rejects it. `connectTimeout` and
 * `maxRetriesPerRequest` only act when the connection drops; a Redis that stays connected but
 * stops answering would otherwise leave the commands of the rate limit, the locks and the mail
 * queue pending forever. Every user of this client survives a rejected command - the locks fail
 * closed, the rate limit lets the call through (#2161).
 */
export const COMMAND_TIMEOUT_MS = 1000;

/**
 * How long a connection with pending commands may stay silent before it is closed and opened
 * again. A connection that died without a FIN would otherwise stay `ready` with every command
 * timing out on it, until the kernel gives up on it minutes later. It is well above the command
 * timeout because its timer, too, fires before the replies that arrived during an event loop
 * stall are read.
 */
export const SOCKET_TIMEOUT_MS = 5000;

export const redis =
  globalForRedis.redis ??
  (isBuild
    ? (new Proxy(
        {},
        {
          get: (_target, property): unknown => {
            if (property === 'get')
              return async (): Promise<string | null> => {
                await Promise.resolve();
                return null;
              };
            if (property === 'set')
              return async (): Promise<void> => {
                await Promise.resolve();
              };
            if (property === 'on') return (): void => {};
            // Return a no-op function for any other method to prevent crashes
            return (): void => {};
          },
        },
      ) as unknown as Redis)
    : new Redis(env.REDIS_URL, {
        connectTimeout: 2000,
        commandTimeout: COMMAND_TIMEOUT_MS,
        socketTimeout: SOCKET_TIMEOUT_MS,
        maxRetriesPerRequest: 1,
        retryStrategy: (times: number): number | void | null => Math.min(times * 50, 2000),
      }));

if (env.NODE_ENV !== 'production') globalForRedis.redis = redis;

/**
 * Connection errors repeat on every reconnect attempt — about every 2 s during an outage — and
 * at error level they would drown the log the alerts read (#2161). The first one is logged at
 * error, the ones within a minute at debug, which production switches on with `LOG_LEVEL`.
 */
const ERROR_LOG_INTERVAL_MS = 60_000;
let lastErrorLoggedAt = Number.NEGATIVE_INFINITY;

redis.on('error', (error: { code: string }) => {
  if (error.code === 'EAI_AGAIN') return;
  const now = Math.round(performance.timeOrigin + performance.now());
  if (now - lastErrorLoggedAt < ERROR_LOG_INTERVAL_MS) {
    logger.debug('Redis connection error', { error });
    return;
  }
  lastErrorLoggedAt = now;
  logger.error('Redis connection error', { error });
});
