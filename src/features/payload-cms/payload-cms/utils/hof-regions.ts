import type { RegionKey } from '@/config/regions';

/** How the Cevi.DB groups of the Höfe write each region, lower case and without spaces. */
const REGION_OF_PREFIX: ReadonlyMap<string, RegionKey> = new Map([
  ['basel', 'region_basel'],
  ['zürich', 'region_zuerich'],
  ['ws', 'region_ws'],
  ['agsoluzg', 'ag_so_lu_zg'],
  ['bern', 'region_bern'],
  ['ostschweiz', 'region_ostschweiz'],
  ['unionromande', 'uc'],
]);

/**
 * The regions of a Hof, read off the name of its Cevi.DB group: "Region Zürich - Uster" is in
 * one, "AGSOLUZG/Ostschweiz - Horw + Herisau" in two. Empty for a name without such a prefix,
 * or with a part nobody can read: one wrong half would hide a Hof from its region unnoticed.
 */
export const regionsOfGroupName = (groupName: string): RegionKey[] => {
  // Cevi.DB has plain and non-breaking spaces in front of the dash
  const [prefix, ...rest] = groupName.normalize('NFC').split(/\s+-\s+/u);
  if (prefix === undefined || rest.length === 0) return [];
  const regions = prefix.split('/').map((part) =>
    REGION_OF_PREFIX.get(
      part
        .toLowerCase()
        .replaceAll(/\bregion\b/gu, '')
        .replaceAll(/\s/gu, ''),
    ),
  );
  return regions.includes(undefined)
    ? []
    : [...new Set(regions.filter((region) => region !== undefined))];
};
