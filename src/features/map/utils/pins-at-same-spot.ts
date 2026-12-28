import { distanceKmBetween } from '@/features/map/utils/camp-distance';

/** Two places this close are one spot on the overview, where their pins cover each other. */
const SAME_SPOT_METRES = 20;

interface Pin {
  icon: string | null | undefined;
  /** the lower, the more important */
  rank: number;
  position: [number, number];
}

const isSameSpot = (a: Pin, b: Pin): boolean =>
  a.icon === b.icon && distanceKmBetween(a.position, b.position) * 1000 <= SAME_SPOT_METRES;

/**
 * Gathers the pins of one kind that stand at the same spot. Pins of different kinds stay apart: a
 * WC behind the pin of a water tap would be lost.
 * @param pins the pins on the map
 * @returns the groups, each led by its most important pin, and alone where nothing is close
 */
export const groupPinsAtSameSpot = <T extends Pin>(pins: readonly T[]): [T, ...T[]][] => {
  const groups: [T, ...T[]][] = [];
  for (const pin of [...pins].sort((a, b) => a.rank - b.rank)) {
    const group = groups.find(([lead]) => isSameSpot(lead, pin));
    if (group === undefined) groups.push([pin]);
    else group.push(pin);
  }
  return groups;
};
