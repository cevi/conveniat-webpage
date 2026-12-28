/** A box on the map in pixels, from its top left corner. */
interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LabelToPlace {
  id: string;
  /** Where the pin stands, in pixels. */
  point: { x: number; y: number };
  width: number;
  height: number;
}

/** The label's top left corner, counted from its pin. */
export interface LabelOffset {
  x: number;
  y: number;
}

/** From the middle of a pin to its label. */
const PIN_CLEARANCE = 15;
const LABEL_GAP = 4;

const overlap = (a: Box, b: Box): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

const boxAt = ({ point, width, height }: LabelToPlace, offset: LabelOffset): Box => ({
  x: point.x + offset.x,
  y: point.y + offset.y,
  width,
  height,
});

const offsetsOf = ({ width, height }: LabelToPlace): LabelOffset[] => {
  const above = -height - PIN_CLEARANCE;
  const below = PIN_CLEARANCE;
  return [
    { x: -width / 2, y: above },
    { x: -width / 2, y: below },
    { x: PIN_CLEARANCE, y: -height / 2 },
    { x: -width - PIN_CLEARANCE, y: -height / 2 },
    { x: -width, y: above },
    { x: 0, y: above },
    { x: -width, y: below },
    { x: 0, y: below },
  ];
};

/**
 * Finds a place next to its pin for each label, so that none covers another label or a pin.
 *
 * @param labels - the most important first: they choose before the others
 * @param map - the size of the map; a label stays inside it
 * @param taken - what lies on the map already, like its buttons
 * @returns the place of each label by its id, without those that found none
 */
export const placeLabels = (
  labels: LabelToPlace[],
  map: { width: number; height: number },
  taken: Box[] = [],
): Map<string, LabelOffset> => {
  const occupied: Box[] = [
    ...taken,
    ...labels.map(({ point }) => ({ x: point.x - 10, y: point.y - 10, width: 20, height: 20 })),
  ];
  const placed = new Map<string, LabelOffset>();

  for (const label of labels) {
    const { width, height } = label;
    const offset = offsetsOf(label).find((candidate) => {
      const box = boxAt(label, candidate);
      const isInside =
        box.x >= 0 && box.y >= 0 && box.x + width <= map.width && box.y + height <= map.height;
      return isInside && !occupied.some((other) => overlap(box, other));
    });
    if (offset === undefined) continue;

    placed.set(label.id, offset);
    const box = boxAt(label, offset);
    occupied.push({
      x: box.x - LABEL_GAP,
      y: box.y - LABEL_GAP,
      width: width + 2 * LABEL_GAP,
      height: height + 2 * LABEL_GAP,
    });
  }
  return placed;
};
