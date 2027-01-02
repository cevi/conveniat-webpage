import type Redis from 'ioredis';

/**
 * The client, loaded on the first count: every tRPC procedure imports this module, and the client
 * connects as soon as it is loaded.
 */
const redisClient = async (): Promise<Redis> => {
  const { redis } = await import('@/lib/db/redis');
  return redis;
};

/** Opening the same thing again within this time adds no second entry. */
const REPEATED_READ_SECONDS = 60 * 60;

/** Whether a person opens this for the first time within the hour. Without Redis they do. */
export const isFirstRead = async (actorId: string | null, what: string): Promise<boolean> => {
  try {
    const key = `audit-read:${actorId}:${what}`;
    const redis = await redisClient();
    return (await redis.set(key, '1', 'EX', REPEATED_READ_SECONDS, 'NX')) !== null;
  } catch {
    return true;
  }
};

/** How often this happened within the hour from the first time, this time included; 1 without Redis. */
export const countWithinHour = async (key: string): Promise<number> => {
  try {
    const redis = await redisClient();
    const count = await redis.incr(key);
    if (count === 1) await redis.expire(key, REPEATED_READ_SECONDS);
    return count;
  } catch {
    return 1;
  }
};
