import type { NoteBox } from '@/features/concepts/utils/place-notes';
import { placeNotes } from '@/features/concepts/utils/place-notes';

const note = (name: string, wanted: number, height = 40): NoteBox => ({ name, wanted, height });
const place = (notes: NoteBox[], openNote?: string, end = 1000): [string, number][] => [
  ...placeNotes(notes, { start: 30, end, openNote }),
];

describe('placeNotes', () => {
  it('puts every note beside its text, in the order of the text', () => {
    expect(place([note('b', 500), note('a', 100)])).toEqual([
      ['a', 100],
      ['b', 500],
    ]);
  });

  it('moves a note down that would lie on the one before', () => {
    expect(place([note('a', 100), note('b', 120), note('c', 400)])).toEqual([
      ['a', 100],
      ['b', 146],
      ['c', 400],
    ]);
  });

  it('keeps the open note beside its text and moves the others away', () => {
    expect(place([note('a', 100), note('b', 120, 200), note('c', 130)], 'b')).toEqual([
      ['a', 74],
      ['b', 120],
      ['c', 326],
    ]);
  });

  it('never moves a note above the start', () => {
    expect(place([note('a', 30), note('b', 40)], 'b')).toEqual([
      ['a', 30],
      ['b', 76],
    ]);
    expect(place([note('a', 0)])).toEqual([['a', 30]]);
  });

  it('moves the notes at the end up, so they stay beside their topic', () => {
    expect(place([note('a', 100), note('b', 380), note('c', 390)], undefined, 400)).toEqual([
      ['a', 100],
      ['b', 314],
      ['c', 360],
    ]);
  });

  it('runs over the end when there is no room for all', () => {
    expect(place([note('a', 60, 300)], 'a', 200)).toEqual([['a', 30]]);
  });
});
