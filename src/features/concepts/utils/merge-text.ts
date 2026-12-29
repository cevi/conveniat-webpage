import type { ChangeObject } from 'diff';
import { diffChars, diffWordsWithSpace } from 'diff';

/** One replaced stretch of a text: `insert` stands where `start` to `end` was. */
interface Replacement {
  start: number;
  end: number;
  insert: string;
}

/** Above this, letters are no longer compared one by one, only words. */
const MAX_LETTERS = 3000;
/** A text with more differences than this counts as written anew. */
const MAX_DIFFERENCES = 4000;

/** How many letters two texts have in common at their start. */
export const sharedStart = (one: string, other: string): number => {
  let length = 0;
  while (length < one.length && length < other.length && one[length] === other[length]) length += 1;
  return length;
};

/** How many letters two texts have in common at their end. */
export const sharedEnd = (one: string, other: string): number => {
  let length = 0;
  while (
    length < one.length &&
    length < other.length &&
    one.at(-1 - length) === other.at(-1 - length)
  ) {
    length += 1;
  }
  return length;
};

/** What has to be replaced in one text to get another, in order and without overlaps. */
const replacements = (from: string, to: string): Replacement[] => {
  if (from === to) return [];
  const before = sharedStart(from, to);
  const after = sharedEnd(from.slice(before), to.slice(before));
  const [removed, added] = [
    from.slice(before, from.length - after),
    to.slice(before, to.length - after),
  ];
  const whole = [{ start: before, end: before + removed.length, insert: added }];
  if (removed === '' || added === '') return whole;

  const options = { maxEditLength: MAX_DIFFERENCES };
  const changes: ChangeObject<string>[] | undefined =
    removed.length + added.length <= MAX_LETTERS
      ? diffChars(removed, added, options)
      : diffWordsWithSpace(removed, added, options);
  if (changes === undefined) return whole;

  const found: Replacement[] = [];
  let position = before;
  for (const change of changes) {
    const last = found.at(-1);
    if (change.added) {
      if (last?.end === position) last.insert += change.value;
      else found.push({ start: position, end: position, insert: change.value });
      continue;
    }
    if (change.removed) {
      const end = position + change.value.length;
      if (last?.end === position) last.end = end;
      else found.push({ start: position, end, insert: '' });
    }
    position += change.value.length;
  }
  return found;
};

/**
 * Brings together two texts that were both made from the same one, letter by letter: what either
 * side took out is gone, and what both put in is there. When both put the same at the same place it
 * is there once, so a change that is sent twice counts once.
 */
export const mergeTexts = (base: string, mine: string, theirs: string): string => {
  if (mine === base || mine === theirs) return theirs;
  if (theirs === base) return mine;
  const removed = new Uint8Array(base.length);
  const collect = (text: string): Map<number, string> =>
    new Map(
      replacements(base, text).map(({ start, end, insert }) => {
        removed.fill(1, start, end);
        return [start, insert];
      }),
    );
  const [fromThem, fromMe] = [collect(theirs), collect(mine)];
  let merged = '';
  for (let position = 0; position <= base.length; position += 1) {
    const theirInsert = fromThem.get(position) ?? '';
    const myInsert = fromMe.get(position) ?? '';
    merged += theirInsert + (myInsert === theirInsert ? '' : myInsert);
    if (position < base.length && removed[position] === 0) merged += base[position] ?? '';
  }
  return merged;
};

/**
 * Where a place in one text is in another. `side` says on which side of a text that was put in
 * right there the place stays.
 */
export const movePosition = (
  from: string,
  to: string,
  position: number,
  side: 'before' | 'after',
): number => {
  let moved = position;
  for (const { start, end, insert } of replacements(from, to)) {
    if (start > position || (start === position && side === 'before')) break;
    // a place inside of what was taken out goes to where that was
    moved +=
      end <= position
        ? insert.length - (end - start)
        : start - position + (side === 'after' ? insert.length : 0);
  }
  return moved;
};
