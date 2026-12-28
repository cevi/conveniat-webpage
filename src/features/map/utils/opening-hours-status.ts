import { addDays, formatMinutes, parseTimeRange } from '@/features/map/utils/time-range';
import type { CampMapAnnotation } from '@/features/payload-cms/payload-types';
import { campClockOf } from '@/utils/camp-clock';

type OpeningHours = NonNullable<CampMapAnnotation['openingHours']>;

const MINUTES_PER_DAY = 1440;
const DAYS_PER_WEEK = 7;

/** in the order of `Date.getUTCDay()` */
const WEEKDAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;

export interface OpeningHoursChange {
  /** "20:00", on the camp's clock */
  time: string;
  /** the day as `YYYY-MM-DD`, only where the time alone would be read as the wrong day */
  dayKey?: string;
}

export interface OpeningHoursStatus {
  isOpen: boolean;
  /** when an open place closes, or a closed one opens; absent for one that never closes */
  changesAt?: OpeningHoursChange;
}

interface Interval {
  start: number;
  end: number;
}

/** The hours of one day: the entries for its weekday, or the daily ones where it has none. */
const hoursOn = (openingHours: OpeningHours, dayKey: string): Interval[] => {
  const weekday = WEEKDAYS[new Date(`${dayKey}T00:00:00Z`).getUTCDay()];
  const own = openingHours.filter(({ day }) => day === weekday);
  const entries =
    own.length > 0 ? own : openingHours.filter(({ day }) => day === undefined || day === null);
  return entries.flatMap(({ time }) => {
    const range = parseTimeRange(time);
    if (range === undefined) return [];
    // "00:00 - 00:00" is the whole day, not a moment
    return [range.end === range.start ? { ...range, end: range.end + MINUTES_PER_DAY } : range];
  });
};

/** Joins what overlaps or follows without a gap; "00:00 - 23:59" goes on at midnight. */
const joined = (intervals: readonly Interval[]): Interval[] => {
  const result: Interval[] = [];
  for (const interval of [...intervals].sort((a, b) => a.start - b.start)) {
    const last = result.at(-1);
    if (last !== undefined && interval.start <= last.end + 1) {
      last.end = Math.max(last.end, interval.end);
    } else {
      result.push({ ...interval });
    }
  }
  return result;
};

/**
 * Whether a place is open at `now`, read on the camp's clock, and when that changes. An entry for
 * a weekday replaces the daily ones on that day. `undefined` where no hours are known, so nothing
 * is claimed about the place.
 */
export const openingHoursStatusOf = (
  openingHours: CampMapAnnotation['openingHours'],
  now: Date,
): OpeningHoursStatus | undefined => {
  // the persisted query cache may hold anything an older version stored for a place
  if (!Array.isArray(openingHours)) return undefined;
  const { dayKey: today, minutes } = campClockOf(now);

  // in minutes from today's midnight: from yesterday, whose night may still run, to the same
  // weekday next week, the next opening of a place open once a week
  const intervals: Interval[] = [];
  for (let day = -1; day <= DAYS_PER_WEEK; day++) {
    const midnight = day * MINUTES_PER_DAY;
    for (const { start, end } of hoursOn(openingHours, addDays(today, day))) {
      intervals.push({ start: start + midnight, end: end + midnight });
    }
  }
  if (intervals.length === 0) return undefined;

  const changeAt = (at: number, needsDay: boolean): OpeningHoursChange => ({
    time: formatMinutes(at),
    ...(needsDay && { dayKey: addDays(today, Math.floor(at / MINUTES_PER_DAY)) }),
  });

  const upcoming = joined(intervals).find(({ end }) => minutes < end);
  if (upcoming === undefined) return { isOpen: false };
  if (minutes < upcoming.start) {
    return {
      isOpen: false,
      changesAt: changeAt(upcoming.start, upcoming.start >= MINUTES_PER_DAY),
    };
  }
  // open for a whole week without a gap: it never closes
  if (upcoming.end >= DAYS_PER_WEEK * MINUTES_PER_DAY) return { isOpen: true };
  return {
    isOpen: true,
    changesAt: changeAt(upcoming.end, upcoming.end - minutes >= MINUTES_PER_DAY),
  };
};
