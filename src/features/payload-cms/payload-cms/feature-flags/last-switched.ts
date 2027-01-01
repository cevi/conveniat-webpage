import type { AuditDetails } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import { findAuditEvents } from '@/features/payload-cms/payload-cms/audit-log/audit-log-query';
import { FEATURE_FLAGS_ENTITY } from '@/features/payload-cms/payload-cms/audit-log/record-feature-flags';
import {
  LOG_PATIENCE_MS,
  waitAtMost,
} from '@/features/payload-cms/payload-cms/audit-log/wait-at-most';
import type { AuditEvent } from '@/lib/prisma/client';
import { createLogger } from '@/utils/server-logger';

const logger = createLogger('feature-flags');

export interface LastSwitched {
  at: Date;
  /** empty when the entry names nobody */
  by: string;
}

/** Enough to reach back to the last change of every flag in practice. */
const READ_ENTRIES = 300;

/** Who changed each flag last, from the entries of the audit log, the newest first. */
export const toLastSwitched = (
  events: readonly Pick<AuditEvent, 'actorName' | 'createdAt' | 'details' | 'targetId'>[],
): Record<string, LastSwitched> => {
  const last: Record<string, LastSwitched> = {};
  for (const { actorName, createdAt, details, targetId } of events) {
    // an entry is about one flag, or about a save of several that it lists as fields
    const names = targetId === null ? ((details as AuditDetails).fields ?? []) : [targetId];
    for (const name of names) last[name] ??= { at: createdAt, by: actorName };
  }
  return last;
};

const readLastSwitched = async (): Promise<Record<string, LastSwitched>> => {
  try {
    return toLastSwitched(await findAuditEvents({ entity: FEATURE_FLAGS_ENTITY }, READ_ENTRIES));
  } catch (error: unknown) {
    logger.warn('The last changes of the feature flags could not be read', { error });
    return {};
  }
};

/**
 * Who changed each flag last. Empty when the log cannot be read or takes too long: the switches
 * have to work while the database of the log does not.
 */
export const loadLastSwitched = (): Promise<Record<string, LastSwitched>> =>
  waitAtMost(readLastSwitched(), LOG_PATIENCE_MS, {});
