import type { AccessLevel } from '@/features/payload-cms/payload-cms/utils/access-levels';
import {
  ACCESS_LEVELS,
  highestLevel,
} from '@/features/payload-cms/payload-cms/utils/access-levels';

/*
The rights the full admins give a Cevi.DB group in `/admin/access-overview`, on top of the roles
from the environment. They are kept in memory because the rules that ask for them run
synchronously, `admin.hidden` and the role checks in tRPC among them. `refreshAccessGrants` fills
them from the `access-grants` collection; until it has, and whenever it fails, there are none and
the roles from the environment count alone.
*/

/** One right of a Cevi.DB group. */
export type AccessGrant =
  | {
      kind: 'entry';
      groupId: number;
      /** `collections/<slug>` or `globals/<slug>` */
      entry: string;
      level: AccessLevel;
    }
  | { kind: 'role'; groupId: number; role: string };

const ROLE_TARGET_PREFIX = 'role/';

/** How a role is written in the `target` of a stored right. */
export const toRoleTarget = (role: string): string => `${ROLE_TARGET_PREFIX}${role}`;

/** Whether the `target` of a stored right is a role, and not an entry. */
export const isRoleTarget = (target: string): boolean => target.startsWith(ROLE_TARGET_PREFIX);

const isAccessLevel = (value: unknown): value is AccessLevel =>
  ACCESS_LEVELS.includes(value as AccessLevel);

/** Reads a stored right; undefined for one that says neither a role nor an entry with a level. */
export const parseAccessGrant = (stored: {
  groupId: number;
  target: string;
  level?: string | null;
}): AccessGrant | undefined => {
  const { groupId, target, level } = stored;
  if (isRoleTarget(target)) {
    return { kind: 'role', groupId, role: target.slice(ROLE_TARGET_PREFIX.length) };
  }
  return isAccessLevel(level) ? { kind: 'entry', groupId, entry: target, level } : undefined;
};

// on `globalThis`, because Next.js bundles this module once per entry point and all of them have
// to see the same rights
const store = globalThis as { __conveniatAccessGrants?: readonly AccessGrant[] };

/** Every right in force. */
export const getAccessGrants = (): readonly AccessGrant[] => store.__conveniatAccessGrants ?? [];

/** Replaces the rights in force. */
export const setAccessGrants = (grants: readonly AccessGrant[]): void => {
  store.__conveniatAccessGrants = grants;
};

/** The highest level some groups were given on an entry. */
export const getGrantedLevel = (
  groupIds: readonly number[],
  entry: string,
): AccessLevel | undefined =>
  highestLevel(
    getAccessGrants().map((grant) =>
      grant.kind === 'entry' && grant.entry === entry && groupIds.includes(grant.groupId)
        ? grant.level
        : undefined,
    ),
  );

/** The groups that were given a role. */
export const getGroupIdsGivenRole = (role: string): number[] =>
  getAccessGrants().flatMap((grant) =>
    grant.kind === 'role' && grant.role === role ? [grant.groupId] : [],
  );

/** The groups that were given a level on at least one entry. */
export const getGroupIdsGivenEntries = (): number[] => [
  ...new Set(getAccessGrants().flatMap((grant) => (grant.kind === 'entry' ? [grant.groupId] : []))),
];
