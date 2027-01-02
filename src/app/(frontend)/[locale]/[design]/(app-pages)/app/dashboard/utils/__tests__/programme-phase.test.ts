import { programmePhaseOf } from '@/app/(frontend)/[locale]/[design]/(app-pages)/app/dashboard/utils/programme-phase';

const entryOn = (
  day: string,
  cancelledAt?: string,
): { timeslot: { date: string; time: string }; cancelledAt?: string } => ({
  timeslot: { date: `${day}T00:00:00.000Z`, time: '10:00 - 11:00' },
  ...(cancelledAt === undefined ? {} : { cancelledAt }),
});

describe('programmePhaseOf', () => {
  // out of order, as a restored copy may be
  const entries = [entryOn('2027-08-02'), entryOn('2027-07-24'), entryOn('2027-07-28')];

  it('counts the days to the first day, across the switch to summer time', () => {
    expect(programmePhaseOf(entries, new Date('2027-01-01T12:00:00Z'))).toEqual({
      kind: 'before',
      firstDay: '2027-07-24',
      daysLeft: 204,
    });
  });

  it('turns the day at midnight on the clock of the camp', () => {
    // 23:59 on July 22, 00:00 on July 23, 00:00 on July 24 in Zurich
    expect(programmePhaseOf(entries, new Date('2027-07-22T21:59:00Z'))).toMatchObject({
      daysLeft: 2,
    });
    expect(programmePhaseOf(entries, new Date('2027-07-22T22:00:00Z'))).toMatchObject({
      daysLeft: 1,
    });
    expect(programmePhaseOf(entries, new Date('2027-07-23T22:00:00Z'))).toEqual({ kind: 'during' });
  });

  it('is over only after the last day, and under way on a day without entries', () => {
    expect(programmePhaseOf(entries, new Date('2027-07-26T12:00:00Z'))).toEqual({ kind: 'during' });
    expect(programmePhaseOf(entries, new Date('2027-08-02T21:59:00Z'))).toEqual({ kind: 'during' });
    expect(programmePhaseOf(entries, new Date('2027-08-02T22:00:00Z'))).toEqual({ kind: 'after' });
  });

  it('does not begin with a cancelled entry', () => {
    const withCancelled = [...entries, entryOn('2027-07-20', '2027-07-01T08:00:00.000Z')];
    expect(programmePhaseOf(withCancelled, new Date('2027-07-20T12:00:00Z'))).toMatchObject({
      firstDay: '2027-07-24',
    });
  });

  it('is missing without a readable day', () => {
    const now = new Date('2027-07-24T12:00:00Z');
    expect(programmePhaseOf([], now)).toEqual({ kind: 'missing' });
    expect(programmePhaseOf([{ timeslot: { date: 'x', time: '' } }], now)).toEqual({
      kind: 'missing',
    });
  });
});
