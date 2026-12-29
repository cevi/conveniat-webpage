import { countFittingNotes } from '@/features/concepts/hooks/use-fitting-notes';

describe('countFittingNotes', () => {
  it('shows every note beside a topic that is high enough', () => {
    expect(countFittingNotes(7, 46, { sheet: 600, opened: 0 })).toBe(7);
  });

  it('leaves room for the button that shows the rest', () => {
    expect(countFittingNotes(7, 46, { sheet: 260, opened: 0 })).toBe(4);
  });

  it('shows fewer while one of them is open', () => {
    expect(countFittingNotes(7, 46, { sheet: 350, opened: 0 })).toBe(7);
    expect(countFittingNotes(7, 46, { sheet: 350, opened: 150 })).toBe(2);
  });

  it('lets the topic grow when not even the open note fits', () => {
    expect(countFittingNotes(7, 46, { sheet: 200, opened: 300 })).toBeUndefined();
  });
});
