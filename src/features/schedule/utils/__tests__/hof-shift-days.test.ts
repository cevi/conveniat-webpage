import type { HofShiftDay, HofShiftPerson } from '@/features/schedule/api/hof-shift-overview';
import { listHofPeople, openSlotsOf, splitHofDays } from '@/features/schedule/utils/hof-shift-days';

const person = (
  personId: string,
  attendance: HofShiftPerson['attendance'] = null,
): HofShiftPerson => ({
  personId,
  name: 'Anna Muster',
  shiftId: `shift-${personId}`,
  shiftTitle: 'Abwasch',
  time: '13:00 - 15:00',
  enrolledAt: '2027-06-12T12:32:00.000Z',
  attendance,
});

const day = (key: string, people: HofShiftPerson[] = []): HofShiftDay => ({
  day: key,
  quota: 2,
  enrolled: people.length,
  people,
  openShifts: [],
});

it('puts today apart from the days gone by and to come', () => {
  const days = [day('2027-07-26'), day('2027-07-27'), day('2027-07-28')];
  expect(splitHofDays(days, '2027-07-27')).toEqual({
    past: [days[0]],
    today: days[1],
    next: [days[2]],
  });
});

it('owes nothing on a day with more people than asked for, or without a quota', () => {
  expect(openSlotsOf({ quota: 3, enrolled: 1 })).toBe(2);
  expect(openSlotsOf({ quota: 3, enrolled: 5 })).toBe(0);
  expect(openSlotsOf({ enrolled: 1 })).toBe(0);
});

it('counts two shifts of a day twice, a missed one not, and keeps namesakes apart', () => {
  const people = listHofPeople([
    day('2027-07-26', [person('a'), person('a'), person('b')]),
    day('2027-07-27', [person('a', 'ABSENT')]),
  ]);
  expect(people).toEqual([
    { id: 'a', name: 'Anna Muster', shifts: 2, days: ['2027-07-26', '2027-07-27'] },
    { id: 'b', name: 'Anna Muster', shifts: 1, days: ['2027-07-26'] },
  ]);
});
