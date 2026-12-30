import type { RouterOutputs } from '@/trpc/client';
import { campClockOf } from '@/utils/camp-clock';
import { isCancelled } from '@/utils/cancelled-entry';
import { parseTimeslot } from '@/utils/timeslot';

type ScheduleEntry = RouterOutputs['schedule']['getScheduleEntries'][number];

const MINUTES_PER_DAY = 24 * 60;

const dayBefore = (dayKey: string): string =>
  new Date(Date.parse(`${dayKey}T12:00:00Z`) - MINUTES_PER_DAY * 60_000).toISOString().slice(0, 10);

const isRunning = (
  entry: Pick<ScheduleEntry, 'timeslot'>,
  { dayKey, minutes }: { dayKey: string; minutes: number },
): boolean => {
  const slot = parseTimeslot(entry.timeslot.time);
  if (slot === undefined) return false;
  // a block past midnight ends after it starts, on the day it began
  const end = slot.end < slot.start ? slot.end + MINUTES_PER_DAY : slot.end;
  const day = String(entry.timeslot.date).slice(0, 10);
  if (day === dayKey) return slot.start <= minutes && minutes < end;
  return day === dayBefore(dayKey) && minutes + MINUTES_PER_DAY < end;
};

/**
 * The places where a programme block runs at `now`, on the camp's clock. Meals, walks and
 * Fixpunkte are left out, as in the programme of a place: they sit on catch-all places like
 * "Lagerplatz".
 */
export const runningPlaceIdsAt = (
  entries: readonly Pick<ScheduleEntry, 'timeslot' | 'kind' | 'location' | 'cancelledAt'>[],
  now: Date,
): Set<string> => {
  const clock = campClockOf(now);
  const ids = new Set<string>();
  for (const { kind, location, timeslot, cancelledAt } of entries) {
    if (typeof kind === 'string' && kind !== 'program') continue;
    if (isCancelled({ cancelledAt })) continue;
    const id = typeof location === 'string' ? location : location?.id;
    if (id !== undefined && isRunning({ timeslot }, clock)) ids.add(id);
  }
  return ids;
};
