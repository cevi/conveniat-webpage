import type { CampScheduleEntryFrontendType } from '@/features/schedule/types/types';
import { dayKeyOf } from '@/features/schedule/utils/time-utils';
import { campClockOf } from '@/utils/camp-clock';
import { isCancelled } from '@/utils/cancelled-entry';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Where today stands to the days of the programme. */
export type ProgrammePhase =
  | { kind: 'missing' }
  /** `firstDay` is `YYYY-MM-DD`, `daysLeft` at least 1 */
  | { kind: 'before'; firstDay: string; daysLeft: number }
  | { kind: 'during' }
  | { kind: 'after' };

/**
 * Whether the programme is still ahead, under way or over, on the camp's clock. Its first and
 * last day come from the entries themselves, so nobody maintains a date and it answers offline.
 */
export const programmePhaseOf = (
  entries: readonly Pick<CampScheduleEntryFrontendType, 'timeslot' | 'cancelledAt'>[],
  now: Date,
): ProgrammePhase => {
  const days = entries
    .filter((entry) => !isCancelled(entry))
    .map((entry) => dayKeyOf(entry.timeslot.date))
    .filter((day) => day !== '')
    .sort();
  const firstDay = days[0];
  const lastDay = days.at(-1);
  if (firstDay === undefined || lastDay === undefined) return { kind: 'missing' };

  const { dayKey: today } = campClockOf(now);
  if (today < firstDay) {
    const daysLeft = Math.round((Date.parse(firstDay) - Date.parse(today)) / DAY_MS);
    return { kind: 'before', firstDay, daysLeft };
  }
  return { kind: today > lastDay ? 'after' : 'during' };
};
