import type {
  AccessOperation,
  EntityAccess,
} from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import { rankOf } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';

/** The levels the access overview sums the single operations up to, from the least to the most. */
export const ACCESS_LEVELS = ['view', 'edit', 'manage'] as const;

export type AccessLevel = (typeof ACCESS_LEVELS)[number];

/** The operations that make up a level. Old versions hold every value of a document, so reading them is viewing. */
const LEVEL_OPERATIONS: Record<AccessLevel, AccessOperation[]> = {
  view: ['read', 'readVersions'],
  edit: ['update'],
  manage: ['create', 'delete'],
};

/** What a subject holds on one entry beyond what every logged-in person has. */
export interface HeldLevel {
  level: AccessLevel;
  /** A rule behind the level narrows it to some documents. */
  onlySomeEntries: boolean;
}

/** Whether a level reaches at least another one; holding nothing reaches none. */
export const reachesLevel = (level: AccessLevel | undefined, wanted: AccessLevel): boolean =>
  level !== undefined && ACCESS_LEVELS.indexOf(level) >= ACCESS_LEVELS.indexOf(wanted);

/** The highest of some levels, or undefined when there is none. */
export const highestLevel = (
  levels: readonly (AccessLevel | undefined)[],
): AccessLevel | undefined => ACCESS_LEVELS.findLast((level) => levels.includes(level));

/**
 * The level a subject holds on an entry beyond every logged-in person. Undefined when the subject
 * gets nothing there that anybody else would not get too.
 */
export const getHeldLevel = (
  access: EntityAccess,
  everyone: EntityAccess,
): HeldLevel | undefined => {
  const isGained = (operation: AccessOperation): boolean =>
    rankOf(access, operation) > rankOf(everyone, operation);
  const level = ACCESS_LEVELS.findLast((candidate) =>
    LEVEL_OPERATIONS[candidate].some((operation) => isGained(operation)),
  );
  if (level === undefined) return undefined;

  return {
    level,
    onlySomeEntries: LEVEL_OPERATIONS[level]
      .filter((operation) => isGained(operation))
      .every((operation) => access.operations[operation] === 'conditional'),
  };
};

/** One level a subject holds in an area, with the entries it holds it on. */
export interface AreaShare {
  level: AccessLevel;
  /** The level covers the whole area. */
  isWhole: boolean;
  /** Positions of the entries within the area. */
  positions: number[];
}

/**
 * Sums an area up for one subject, the highest level first. `ceilings` holds the highest level
 * anybody has on each entry: a setting can be edited but never created, so a subject that holds
 * the ceiling everywhere manages the whole area.
 */
export const summariseArea = (
  levels: readonly (AccessLevel | undefined)[],
  ceilings: readonly (AccessLevel | undefined)[],
): AreaShare[] => {
  const highest = highestLevel(levels);
  if (highest === undefined) return [];

  const allPositions = levels.map((_, position) => position);
  if (levels.every((level, position) => level === ceilings[position])) {
    return [{ level: highest, isWhole: true, positions: allPositions }];
  }

  const shown = levels.map((level, position) =>
    highest === 'manage' && level === 'edit' && ceilings[position] === 'edit' ? highest : level,
  );
  return ACCESS_LEVELS.toReversed().flatMap((level) => {
    const positions = allPositions.filter((position) => shown[position] === level);
    return positions.length === 0
      ? []
      : [{ level, isWhole: positions.length === levels.length, positions }];
  });
};
