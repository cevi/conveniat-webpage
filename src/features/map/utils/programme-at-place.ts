import { addDays, parseTimeRange } from '@/features/map/utils/time-range';
import type { RouterOutputs } from '@/trpc/client';
import { isCancelled } from '@/utils/cancelled-entry';

export type CampScheduleEntry = RouterOutputs['schedule']['getScheduleEntries'][number];

/** The id of a relation, populated or not. */
export const idOf = (value: unknown): string | undefined => {
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && value !== null && 'id' in value) {
    return typeof value.id === 'string' ? value.id : undefined;
  }
  return undefined;
};

/** The day a block starts on, as `YYYY-MM-DD`. */
export const dayKeyOf = (entry: Pick<CampScheduleEntry, 'timeslot'>): string =>
  String(entry.timeslot.date).slice(0, 10);

/**
 * Whether an entry is a block with a page to open. Meals, walks and Fixpunkte have none, and the
 * Fixpunkte sit on catch-all places like "Lagerplatz", where a Tagwache a day would bury the
 * programme.
 */
export const isBlock = (entry: Pick<CampScheduleEntry, 'kind'>): boolean =>
  typeof entry.kind !== 'string' || entry.kind === 'program';

/** Whether one of the user's own Quartiere is among those of the entry. */
export const isForMyQuartier = (
  entry: Pick<CampScheduleEntry, 'quartiere'>,
  myQuartierIds: ReadonlySet<string>,
): boolean =>
  (entry.quartiere ?? []).some((quartier) => {
    const id = idOf(quartier);
    return id !== undefined && myQuartierIds.has(id);
  });

/**
 * The block that runs at `now`, a moment on the camp's clock: the one of the user's own Quartier
 * where several run, else the one that started last. A block that began yesterday counts until it
 * ends after midnight.
 */
export const findRunningBlock = (
  schedule: readonly CampScheduleEntry[],
  myQuartierIds: ReadonlySet<string>,
  now: { dayKey: string; minutes: number },
): CampScheduleEntry | undefined => {
  const yesterday = addDays(now.dayKey, -1);
  /** minutes since the block started, or `undefined` while it does not run */
  const runningFor = (entry: CampScheduleEntry): number | undefined => {
    const range = parseTimeRange(entry.timeslot.time);
    if (range === undefined || !isBlock(entry) || isCancelled(entry)) return undefined;
    const dayKey = dayKeyOf(entry);
    if (dayKey !== now.dayKey && dayKey !== yesterday) return undefined;
    const minutes = dayKey === yesterday ? now.minutes + 1440 : now.minutes;
    return range.start <= minutes && minutes < range.end ? minutes - range.start : undefined;
  };

  return schedule
    .flatMap((entry) => {
      const minutes = runningFor(entry);
      return minutes === undefined
        ? []
        : [{ entry, minutes, isMine: isForMyQuartier(entry, myQuartierIds) }];
    })
    .sort((a, b) => Number(b.isMine) - Number(a.isMine) || a.minutes - b.minutes)[0]?.entry;
};
