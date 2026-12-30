import type { HofShiftDay } from '@/features/schedule/api/hof-shift-overview';

/** How many Einsätze of the day the Hof still has to take on. */
export const openSlotsOf = (day: Pick<HofShiftDay, 'quota' | 'enrolled'>): number =>
  Math.max(0, (day.quota ?? 0) - day.enrolled);

/** The days of a Hof around today, a camp day as `YYYY-MM-DD`. */
export const splitHofDays = (
  days: readonly HofShiftDay[],
  today: string,
): { past: HofShiftDay[]; today: HofShiftDay | undefined; next: HofShiftDay[] } => ({
  past: days.filter((day) => day.day < today),
  today: days.find((day) => day.day === today),
  next: days.filter((day) => day.day > today),
});

/** One person of the Hof with every shift they are enrolled in. */
export interface HofPerson {
  id: string;
  name: string;
  /** the shifts that count: all but those the Schichtleitung marked them absent from */
  shifts: number;
  /** each day once, however many shifts they have on it */
  days: string[];
}

/** Who of the Hof does how much, the most shifts first. */
export const listHofPeople = (days: readonly HofShiftDay[]): HofPerson[] => {
  const people = new Map<string, HofPerson>();
  for (const { day, people: ofDay } of days) {
    for (const { personId: id, name, attendance } of ofDay) {
      // the persisted cache of an older build holds people without an id
      const personId = (id as string | undefined) ?? name;
      const person = people.get(personId) ?? { id: personId, name, shifts: 0, days: [] };
      if (attendance !== 'ABSENT') person.shifts += 1;
      if (!person.days.includes(day)) person.days.push(day);
      people.set(personId, person);
    }
  }
  return [...people.values()].toSorted((a, b) =>
    a.shifts === b.shifts ? a.name.localeCompare(b.name, 'de') : b.shifts - a.shifts,
  );
};
