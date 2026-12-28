import { CAMP_PHASES } from '@/features/payload-cms/components/form/utils/camp-phases';
import { campClockOf } from '@/utils/camp-clock';

const campStart = CAMP_PHASES.find((phase) => phase.key === 'main')?.startDate;

/**
 * Whether Home reminds somebody without push of what they miss. Going on without push ends the
 * reminder, and the start of the Hauptlager brings it back once: from then on a warning can be
 * about the place they are at.
 *
 * @param declinedAt when they last went on without push, in milliseconds since the epoch, 0 for never
 */
export const isPushReminderDue = (declinedAt: number, now: Date): boolean => {
  if (declinedAt === 0) return true;
  if (campStart === undefined) return false;
  return (
    campClockOf(new Date(declinedAt)).dayKey < campStart && campClockOf(now).dayKey >= campStart
  );
};
