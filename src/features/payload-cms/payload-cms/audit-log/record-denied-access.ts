import type { NewAuditEvent } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import { countWithinHour } from '@/features/payload-cms/payload-cms/audit-log/first-read';
import { queueAuditEvent } from '@/features/payload-cms/payload-cms/audit-log/record-audit-event';

/** Whether this count of refusals gets an entry: the first, the tenth, the hundredth and so on. */
const isWorthAnEntry = (count: number): boolean => Number.isInteger(Math.log10(count));

/**
 * Records a request the rules refused. A scanner sends thousands, so
 * within an hour one person or address gets an entry for the first refusal at a place, the tenth,
 * the hundredth and so on, each with the count. Without Redis every refusal is an entry.
 */
export const recordDeniedAccess = async (event: NewAuditEvent): Promise<void> => {
  const who = event.actorId ?? event.origin?.ip ?? 'unknown';
  const attempts = await countWithinHour(`audit-denied:${who}:${event.entity}`);
  if (!isWorthAnEntry(attempts)) return;
  queueAuditEvent({ ...event, details: { ...event.details, attempts } }, 'denied');
};
