import { formatProgrammeAge } from '@/features/schedule/utils/programme-age';

const at = (iso: string): number => Date.parse(iso);
// a Thursday, 16:00 at the camp
const now = new Date('2027-07-29T14:00:00.000Z');

describe('formatProgrammeAge', () => {
  it.each([
    ['2027-07-29T12:05:00.000Z', 'Stand: heute, 14:05'],
    // 00:30 at the camp, still the day before in UTC
    ['2027-07-28T22:30:00.000Z', 'Stand: heute, 00:30'],
    ['2027-07-28T12:05:00.000Z', 'Stand: gestern, 14:05'],
    ['2027-07-25T07:20:00.000Z', 'Stand: So, 09:20'],
    // the same weekday a week ago must not read like today's
    ['2027-07-22T07:20:00.000Z', 'Stand: 22. Juli, 09:20'],
  ])('says for %s: %s', (fetchedAt, expected) => {
    expect(formatProgrammeAge(at(fetchedAt), now, 'de')).toBe(expected);
  });

  it('speaks French and English', () => {
    const yesterday = at('2027-07-28T12:05:00.000Z');
    expect(formatProgrammeAge(yesterday, now, 'fr')).toBe('Actualisé : hier, 14:05');
    expect(formatProgrammeAge(yesterday, now, 'en')).toBe('As of yesterday, 14:05');
    const sunday = at('2027-07-25T07:20:00.000Z');
    expect(formatProgrammeAge(sunday, now, 'fr')).toBe('Actualisé : dim, 09:20');
    expect(formatProgrammeAge(sunday, now, 'en')).toBe('As of Sun, 09:20');
  });
});
