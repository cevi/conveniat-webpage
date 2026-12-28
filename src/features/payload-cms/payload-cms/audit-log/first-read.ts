import { redis } from '@/lib/db/redis';

/** Opening the same thing again within this time adds no second entry. */
const REPEATED_READ_SECONDS = 60 * 60;

/** Whether a person opens this for the first time within the hour. Without Redis they do. */
export const isFirstRead = async (actorId: string | null, what: string): Promise<boolean> => {
  try {
    const key = `audit-read:${actorId}:${what}`;
    return (await redis.set(key, '1', 'EX', REPEATED_READ_SECONDS, 'NX')) !== null;
  } catch {
    return true;
  }
};
