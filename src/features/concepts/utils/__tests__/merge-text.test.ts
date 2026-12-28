import { mergeTexts, movePosition } from '@/features/concepts/utils/merge-text';

const BASE = 'Der Hof holt das Material. Er bringt es am Abend zurück.';

describe('mergeTexts', () => {
  it('keeps what two people wrote in different sentences', () => {
    const mine = BASE.replace('das Material', 'das Material im Zelt');
    const theirs = BASE.replace('am Abend', 'am Morgen');
    expect(mergeTexts(BASE, mine, theirs)).toBe(
      'Der Hof holt das Material im Zelt. Er bringt es am Morgen zurück.',
    );
  });

  it('keeps both words that were typed at the same place', () => {
    const merged = mergeTexts('Hof', 'Hof Uster', 'Hof Horgen');
    expect(merged).toContain('Uster');
    expect(merged).toContain('Horgen');
  });

  it('takes a change that arrives twice only once', () => {
    const mine = BASE.replace('Abend', 'späten Abend');
    expect(mergeTexts(BASE, mine, mine)).toBe(mine);
    const more = `${mine} Danke!`;
    expect(mergeTexts(BASE, mine, more)).toBe(more);
  });

  it('lets a deletion win over the text it took out', () => {
    const theirs = BASE.replace(' Er bringt es am Abend zurück.', '');
    expect(mergeTexts(BASE, BASE.replace('Der Hof', 'Jeder Hof'), theirs)).toBe(
      'Jeder Hof holt das Material.',
    );
  });

  it('ends at the same text for everybody, whatever the order the changes arrive in', () => {
    const [one, other] = [`Neu. ${BASE}`, `${BASE} Ende.`];
    expect(mergeTexts(BASE, one, other)).toBe(mergeTexts(BASE, other, one));
  });

  it('takes back a change although others went on writing', () => {
    const after = BASE.replace('am Abend', 'nie');
    const current = `${after} Danke!`;
    expect(mergeTexts(after, BASE, current)).toBe(`${BASE} Danke!`);
  });
});

describe('movePosition', () => {
  it('moves a cursor with the text before it', () => {
    expect(movePosition('abc', 'XXabc', 2, 'before')).toBe(4);
    expect(movePosition('abc', 'abcXX', 2, 'before')).toBe(2);
  });

  it('stays on its side of a text put in right there', () => {
    expect(movePosition('abc', 'aXbc', 1, 'before')).toBe(1);
    expect(movePosition('abc', 'aXbc', 1, 'after')).toBe(2);
  });

  it('goes to where the text around it was', () => {
    expect(movePosition('eins zwei drei', 'eins drei', 7, 'before')).toBe(5);
  });
});
