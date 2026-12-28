export interface NoteBox {
  name: string;
  /** where the top of the note would stand best, beside what it is about */
  wanted: number;
  height: number;
}

/** Between two notes. */
export const NOTE_GAP = 6;

/** Where the notes begin so that each fits above the next, the last one ending at `end` at most. */
const pushUp = (notes: readonly NoteBox[], end: number): number[] => {
  let limit = end;
  return notes
    .toReversed()
    .map(({ wanted, height }) => {
      const top = Math.min(wanted, limit - height);
      limit = top - NOTE_GAP;
      return top;
    })
    .toReversed();
};

/** Where the notes begin so that each fits below the one before, the first at `start` at least. */
const pushDown = (notes: readonly NoteBox[], start: number): number[] => {
  let limit = start;
  return notes.map(({ wanted, height }) => {
    const top = Math.max(wanted, limit);
    limit = top + height + NOTE_GAP;
    return top;
  });
};

const heightOf = (notes: readonly NoteBox[]): number =>
  notes.reduce((sum, { height }) => sum + height + NOTE_GAP, 0);

/**
 * The top of every note between `start` and `end`, in the order of what they are about. Where two
 * would overlap, the lower one moves down, but the open one stays beside its text and the others
 * make room. Notes that need more than the room there is run over `end`.
 */
export const placeNotes = (
  notes: readonly NoteBox[],
  { start, end, openNote }: { start: number; end: number; openNote: string | undefined },
): Map<string, number> => {
  const sorted = notes.toSorted((one, other) => one.wanted - other.wanted);
  const bottom = Math.max(end, start + heightOf(sorted) - NOTE_GAP);
  const at = sorted.findIndex(({ name }) => name === openNote);
  let tops = pushDown(sorted, start);
  const open = sorted[at];
  if (open !== undefined) {
    const above = sorted.slice(0, at);
    const top = Math.max(open.wanted, start + heightOf(above));
    tops = [
      ...pushUp(above, top - NOTE_GAP),
      ...pushDown([{ ...open, wanted: top }, ...sorted.slice(at + 1)], top),
    ];
  }
  const fitted = pushUp(
    sorted.map((note, index) => ({ ...note, wanted: Math.max(start, tops[index] ?? start) })),
    bottom,
  );
  return new Map(sorted.map(({ name }, index) => [name, fitted[index] ?? start]));
};
