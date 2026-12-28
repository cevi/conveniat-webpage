import type { AccessGrant } from '@/features/payload-cms/payload-cms/access-rules/access-grants';
import {
  parseAccessGrant,
  setAccessGrants,
} from '@/features/payload-cms/payload-cms/access-rules/access-grants';
import type { BasePayload } from 'payload';

/** How long another replica may still work with a right that was just taken away. */
const REFRESH_INTERVAL_MS = 15_000;

let hasFailed = false;

/**
 * Loads the rights given in the admin panel. When the database does not answer, nobody holds any:
 * the roles from the environment count alone until the next refresh.
 *
 * @returns whether the rights could be loaded
 */
export const refreshAccessGrants = async (payload: BasePayload): Promise<boolean> => {
  try {
    const { docs } = await payload.find({
      collection: 'access-grants',
      depth: 0,
      pagination: false,
      select: { groupId: true, target: true, level: true },
    });
    setAccessGrants(
      docs.flatMap((stored): AccessGrant | AccessGrant[] => parseAccessGrant(stored) ?? []),
    );
    hasFailed = false;
    return true;
  } catch (error: unknown) {
    setAccessGrants([]);
    // once per outage, not every fifteen seconds of it
    if (!hasFailed) {
      payload.logger.error({ err: error }, 'Could not load the rights given in the admin panel');
    }
    hasFailed = true;
    return false;
  }
};

/**
 * Loads the rights and keeps them current. A change reaches the replica that saved it at once and
 * the others with their next refresh.
 */
export const startRefreshingAccessGrants = async (payload: BasePayload): Promise<void> => {
  await refreshAccessGrants(payload);
  setInterval(() => void refreshAccessGrants(payload), REFRESH_INTERVAL_MS).unref();
};
