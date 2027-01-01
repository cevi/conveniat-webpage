import { isProvisional, provisionalOf } from '@/features/schedule/utils/provisional';

const BEFORE = '2027-07-23';
const provisional = { id: 'a', confirmationStatus: 'provisional' } as const;
const confirmed = { id: 'b', confirmationStatus: 'confirmed' } as const;

describe('isProvisional', () => {
  it('marks a provisional block until the day before the camp, and none from its first day on', () => {
    expect(isProvisional(provisional, BEFORE)).toBe(true);
    expect(isProvisional(provisional, '2027-07-24')).toBe(false);
    expect(isProvisional(provisional, '2027-07-28')).toBe(false);
  });

  it('marks neither a confirmed nor a cancelled block, nor a meal', () => {
    expect(isProvisional(confirmed, BEFORE)).toBe(false);
    expect(isProvisional({ ...provisional, cancelledAt: '2027-05-12T08:00:00.000Z' }, BEFORE)).toBe(
      false,
    );
    expect(isProvisional({ ...provisional, kind: 'meal' }, BEFORE)).toBe(false);
  });

  it('marks no block restored from a copy that does not know the status', () => {
    expect(isProvisional({}, BEFORE)).toBe(false);
  });
});

describe('provisionalOf', () => {
  it('says it once for a day on which every block is provisional', () => {
    const meal = { id: 'm', kind: 'meal', confirmationStatus: 'confirmed' } as const;
    expect(provisionalOf([provisional, meal], BEFORE)).toEqual({
      isWholeDay: true,
      ids: new Set(),
    });
  });

  it('names the blocks on a day where others are confirmed', () => {
    expect(provisionalOf([provisional, confirmed], BEFORE)).toEqual({
      isWholeDay: false,
      ids: new Set(['a']),
    });
  });

  it('says nothing about a day without blocks', () => {
    expect(provisionalOf([], BEFORE)).toEqual({ isWholeDay: false, ids: new Set() });
  });
});
