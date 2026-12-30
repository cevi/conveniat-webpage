import { runningPlaceIdsAt } from '@/features/map/utils/running-places';

type Entry = Parameters<typeof runningPlaceIdsAt>[0][number];

const entry = (
  location: string,
  time: string,
  overrides: { date?: string; kind?: string } = {},
): Entry =>
  ({
    location: { id: location },
    kind: overrides.kind,
    timeslot: { date: `${overrides.date ?? '2027-07-26'}T12:00:00.000Z`, time },
  }) as Entry;

const idsAt = (entries: Entry[], instant: string): string[] => [
  ...runningPlaceIdsAt(entries, new Date(instant)),
];

describe('runningPlaceIdsAt', () => {
  it('reads the times on the camp’s clock, two hours ahead of UTC in July', () => {
    const stage = [entry('stage', '14:00 - 16:00')];
    expect(idsAt(stage, '2027-07-26T11:59:00Z')).toEqual([]);
    expect(idsAt(stage, '2027-07-26T12:00:00Z')).toEqual(['stage']);
    expect(idsAt(stage, '2027-07-26T13:59:00Z')).toEqual(['stage']);
    expect(idsAt(stage, '2027-07-26T14:00:00Z')).toEqual([]);
  });

  it('takes the day from the camp’s clock as well', () => {
    // 22:30 UTC is already half past midnight of the next day in the camp
    const night = [entry('watch', '00:00 - 01:00', { date: '2027-07-27' })];
    expect(idsAt(night, '2027-07-26T22:30:00Z')).toEqual(['watch']);
  });

  it('keeps a block past midnight running until it ends', () => {
    const concert = [entry('stage', '22:30 - 00:30')];
    expect(idsAt(concert, '2027-07-26T21:59:00Z')).toEqual(['stage']);
    expect(idsAt(concert, '2027-07-26T22:29:00Z')).toEqual(['stage']);
    expect(idsAt(concert, '2027-07-26T22:30:00Z')).toEqual([]);
  });

  it('leaves out meals, walks, Fixpunkte, cancelled blocks, and what has no place or time', () => {
    const entries = [
      entry('meal', '14:00 - 16:00', { kind: 'meal' }),
      entry('walk', '14:00 - 16:00', { kind: 'transfer' }),
      entry('unreadable', 'nachmittags'),
      { ...entry('gone', '14:00 - 16:00'), location: null },
      { ...entry('off', '14:00 - 16:00'), cancelledAt: '2027-07-25T08:00:00.000Z' },
      { ...entry('', '14:00 - 16:00'), location: 'unpopulated' },
    ];
    expect(idsAt(entries, '2027-07-26T13:00:00Z')).toEqual(['unpopulated']);
  });
});
