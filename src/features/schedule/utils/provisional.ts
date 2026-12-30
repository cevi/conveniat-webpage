import { CAMP_PHASES } from '@/features/payload-cms/components/form/utils/camp-phases';
import type { CampScheduleEntryFrontendType } from '@/features/schedule/types/types';
import { kindOf } from '@/features/schedule/utils/programme-utils';
import { isCancelled } from '@/utils/cancelled-entry';

const FIRST_CAMP_DAY = CAMP_PHASES.find(({ key }) => key === 'main')?.startDate ?? '';

type Entry = Pick<CampScheduleEntryFrontendType, 'kind' | 'cancelledAt' | 'confirmationStatus'>;

const isBlockTakingPlace = (entry: Entry): boolean =>
  kindOf(entry) === 'program' && !isCancelled(entry);

/**
 * Whether the app marks a block as provisional. From the first day of the camp on it marks none:
 * people then go by the programme as it stands. A copy a phone kept from before the status
 * existed says nothing, and gets no mark.
 *
 * @param todayKey - today on the camp's clock, as `YYYY-MM-DD`
 */
export const isProvisional = (entry: Entry, todayKey: string): boolean =>
  todayKey < FIRST_CAMP_DAY &&
  isBlockTakingPlace(entry) &&
  entry.confirmationStatus === 'provisional';

/**
 * How a day shows its provisional blocks: `isWholeDay` when all of them are, so that the day says
 * it once, else the ids of the blocks to mark.
 */
export const provisionalOf = (
  entriesOfDay: readonly (Entry & { id: string })[],
  todayKey: string,
): { isWholeDay: boolean; ids: ReadonlySet<string> } => {
  const blocks = entriesOfDay.filter((entry) => isBlockTakingPlace(entry));
  const provisional = blocks.filter((entry) => isProvisional(entry, todayKey));
  const isWholeDay = blocks.length > 0 && provisional.length === blocks.length;
  return { isWholeDay, ids: new Set(isWholeDay ? [] : provisional.map(({ id }) => id)) };
};
