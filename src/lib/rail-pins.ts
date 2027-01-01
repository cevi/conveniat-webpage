/**
 * The pages a user can pin to the rail of the desktop app, below the tabs the CMS sets. The
 * router stores a choice of them per user; `src/components/footer/rail-pins.tsx` gives each one
 * its icon, name and link and decides who sees it.
 */
export const RAIL_PIN_IDS = [
  'einsatzzentrale',
  'material',
  'wristbands',
  'qr',
  'settings',
] as const;

export type RailPinId = (typeof RAIL_PIN_IDS)[number];

const knownIds = new Set<string>(RAIL_PIN_IDS);

/**
 * The pin ids of a stored or sent choice, in their order, without duplicates and without ids this
 * release does not offer, such as one a later release dropped or an older client still sends.
 * Anything but an array is no choice at all.
 *
 * @param value - a stored choice, a request's input or a restored cache entry
 */
export const knownRailPins = (value: unknown): RailPinId[] | undefined => {
  if (!Array.isArray(value)) return undefined;
  const ids = value.filter((id): id is RailPinId => typeof id === 'string' && knownIds.has(id));
  return [...new Set(ids)];
};

/**
 * What the rail pins until the user chooses otherwise: the Einsatzzentrale for whoever reads the
 * alerts, nothing for everybody else.
 *
 * @param readsAlerts - whether the user reads the emergency alerts
 */
export const defaultRailPinsFor = (readsAlerts: boolean): readonly RailPinId[] =>
  readsAlerts ? ['einsatzzentrale'] : [];

/**
 * Whether a choice is the default, pin for pin and in the same order.
 *
 * @param pins - the choice
 * @param defaults - the default of this user, see `defaultRailPinsFor`
 */
export const isDefaultRailPins = (
  pins: readonly RailPinId[],
  defaults: readonly RailPinId[],
): boolean => pins.length === defaults.length && pins.every((id, index) => id === defaults[index]);
