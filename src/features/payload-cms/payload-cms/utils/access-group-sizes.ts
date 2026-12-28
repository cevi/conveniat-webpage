import type { redis as redisClient } from '@/lib/db/redis';
import type { Payload } from 'payload';

const GROUP_SIZES_KEY = 'access-groups:sizes';
/** A few runs of the hourly sync; a size older than that says too little to be shown. */
const GROUP_SIZES_TTL_SECONDS = 3 * 60 * 60;

/** How many people Cevi.DB lists in a group, by the id of the group. */
export type AccessGroupSizes = Record<string, number>;

/**
 * Remembers how many people Cevi.DB lists in each group with rights. The website only knows those
 * who have logged in, so this is what tells how many are missing.
 */
export const storeAccessGroupSizes = async (
  redis: Pick<typeof redisClient, 'set'>,
  sizes: AccessGroupSizes,
): Promise<void> => {
  await redis.set(GROUP_SIZES_KEY, JSON.stringify(sizes), 'EX', GROUP_SIZES_TTL_SECONDS);
};

/** The sizes of the last sync; empty without one, and for every group Cevi.DB does not show in full. */
export const loadAccessGroupSizes = async (payload: Payload): Promise<AccessGroupSizes> => {
  try {
    const { redis } = await import('@/lib/db/redis');
    const stored = await redis.get(GROUP_SIZES_KEY);
    return stored === null ? {} : (JSON.parse(stored) as AccessGroupSizes);
  } catch (error: unknown) {
    // the page is about rights, and works without this number
    payload.logger.warn({ err: error }, 'Could not read the sizes of the Cevi.DB groups');
    return {};
  }
};
