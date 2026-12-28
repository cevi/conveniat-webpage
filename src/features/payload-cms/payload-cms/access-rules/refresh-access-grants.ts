import type { AccessGrant } from '@/features/payload-cms/payload-cms/access-rules/access-grants';
import {
  parseAccessGrant,
  setAccessGrants,
} from '@/features/payload-cms/payload-cms/access-rules/access-grants';
import type { BasePayload } from 'payload';

/** How long another replica may still work with a right that was just taken away. */
const REFRESH_INTERVAL_MS = 15_000;

interface Loads {
  /** The number of the load that started last. */
  started: number;
  /** The number of the load whose answer is in force. */
  inForce: number;
  /** Whether that load could read the rights. */
  hasSucceeded: boolean;
}

// on `globalThis` for the same reason as the rights themselves, see `access-grants.ts`
const store = globalThis as { __conveniatAccessGrantLoads?: Loads };

/**
 * Loads the rights given in the admin panel. When the database does not answer, nobody holds any:
 * the roles from the environment count alone until the next refresh.
 *
 * Loads overlap, so one that started earlier never replaces the answer of a later one. It may have
 * read a right that was taken away in between.
 *
 * @returns whether the rights in force could be loaded
 */
export const refreshAccessGrants = async (payload: BasePayload): Promise<boolean> => {
  const loads = (store.__conveniatAccessGrantLoads ??= {
    started: 0,
    inForce: 0,
    hasSucceeded: true,
  });
  loads.started += 1;
  const load = loads.started;

  const putInForce = (grants: AccessGrant[], hasSucceeded: boolean): void => {
    if (load < loads.inForce) return;
    setAccessGrants(grants);
    loads.inForce = load;
    loads.hasSucceeded = hasSucceeded;
  };

  try {
    const { docs } = await payload.find({
      collection: 'access-grants',
      depth: 0,
      pagination: false,
      select: { groupId: true, target: true, level: true },
    });
    putInForce(
      docs.flatMap((stored): AccessGrant | AccessGrant[] => parseAccessGrant(stored) ?? []),
      true,
    );
  } catch (error: unknown) {
    // once per outage, not every fifteen seconds of it
    if (loads.hasSucceeded) {
      payload.logger.error({ err: error }, 'Could not load the rights given in the admin panel');
    }
    putInForce([], false);
  }
  return loads.hasSucceeded;
};

/**
 * Loads the rights and keeps them current. A change reaches the replica that saved it at once and
 * the others with their next refresh.
 */
export const startRefreshingAccessGrants = async (payload: BasePayload): Promise<void> => {
  await refreshAccessGrants(payload);
  setInterval(() => void refreshAccessGrants(payload), REFRESH_INTERVAL_MS).unref();
};
