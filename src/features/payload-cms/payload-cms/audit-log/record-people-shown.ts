import type { AuditArea } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import { isFirstRead } from '@/features/payload-cms/payload-cms/audit-log/first-read';
import {
  auditActorOf,
  queueAuditEvent,
  recordFailOpen,
} from '@/features/payload-cms/payload-cms/audit-log/record-audit-event';
import { createHash } from 'node:crypto';
import type { PayloadRequest } from 'payload';

/** Most people an entry names. */
const MAX_IDS = 1000;

/**
 * Records that a page of the admin panel outside Payload's collections showed people: a `listed`
 * entry with their ids. The same people to the same person within the hour are one entry, and a
 * page that showed nobody but the person themselves is none. Never fails the page.
 */
export const recordPeopleShown = async (
  request: PayloadRequest,
  { area, entity, ids }: { area: AuditArea; entity: string; ids: readonly string[] },
): Promise<void> =>
  recordFailOpen(area, entity, async () => {
    // the page behind a link the browser loads ahead is not one somebody opened
    if (request.headers.get('next-router-prefetch') !== null) return;
    const actor = auditActorOf(request);
    const others = [...new Set(ids)].filter((id) => id !== actor.actorId);
    if (others.length === 0) return;
    const shown = createHash('sha256').update(others.toSorted().join(',')).digest('hex');
    if (!(await isFirstRead(actor.actorId, `${entity}:${shown}`))) return;
    queueAuditEvent({
      ...actor,
      area,
      action: 'listed',
      entity,
      details: { count: others.length, ids: others.slice(0, MAX_IDS) },
    });
  });
