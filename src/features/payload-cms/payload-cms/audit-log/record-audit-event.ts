import {
  getRolesOfGroups,
  getUserGroups,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import type {
  AuditActor,
  AuditArea,
  NewAuditEvent,
} from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import { mcpKeyIdOf } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-key-context';
import prisma from '@/lib/db/prisma';
import { defineCounter } from '@/lib/telemetry/metrics';
import { formatUserFullName } from '@/utils/format-user-name';
import { createLogger } from '@/utils/server-logger';
import type { PayloadRequest } from 'payload';

const logger = createLogger('audit-log');

const failedWrites = defineCounter<{ area: AuditArea }>({
  scope: 'audit-log',
  name: 'audit_log_write_failures_total',
  description: 'Entries of the audit log that could not be written',
});

/** The person behind a request, as an entry keeps them. */
export const auditActorOf = ({
  user,
  payloadAPI,
  context,
}: Pick<PayloadRequest, 'context' | 'payloadAPI' | 'user'>): AuditActor => ({
  actorId: user ? String(user.id) : null,
  actorName:
    user && 'fullName' in user && typeof user.fullName === 'string'
      ? formatUserFullName(user.fullName, user.nickname ?? undefined)
      : '',
  actorRoles: getRolesOfGroups(getUserGroups(user).map((group) => group.id)),
  // `MCP` is set by the plugin, outside the values Payload types. Our own tools write through the
  // local API, and hand the key on in the context.
  channel:
    (payloadAPI as string) === 'MCP' || mcpKeyIdOf({ context }) !== undefined ? 'mcp' : 'admin',
});

/** An entry could not be written, so what it announces was not done either. */
export class AuditLogUnavailableError extends Error {
  override name = 'AuditLogUnavailableError';
}

type AuditOutcome = 'done' | 'failed';

/** Writes an entry and answers with its id. */
const write = async (event: NewAuditEvent, outcome: AuditOutcome): Promise<string> => {
  const { details, ...rest } = event;
  try {
    const created = await prisma.auditEvent.create({
      data: { ...rest, outcome, details: { ...details } },
    });
    return created.id;
  } catch (error: unknown) {
    failedWrites.add(1, { area: event.area });
    logger.error('Could not write an entry of the audit log', {
      error,
      'audit.area': event.area,
      'audit.action': event.action,
      'audit.entity': event.entity,
      'audit.target_id': event.targetId,
      'user.id': event.actorId,
    });
    throw new AuditLogUnavailableError('The audit log is not available', { cause: error });
  }
};

/** Writes an entry and throws if it cannot: for what must not happen unrecorded. */
export const recordAuditEvent = async (
  event: NewAuditEvent,
  outcome: AuditOutcome = 'done',
): Promise<string> => write(event, outcome);

/**
 * Writes an entry, or logs that it could not: for what has happened already, and for reads.
 * Answers with the id of the entry, if it was written.
 */
export const recordAuditEventIfPossible = async (
  event: NewAuditEvent,
): Promise<string | undefined> => write(event, 'done').catch((): undefined => {});

/** Says that what an earlier entry announced failed, or logs that it could not. */
export const recordFailedAuditEvent = async (event: NewAuditEvent): Promise<void> => {
  await write(event, 'failed').catch(() => {});
};

/**
 * Makes a change only once its entry is written. The documents are in MongoDB and the log is in
 * Postgres, so no transaction holds both: a change that fails after its entry gets a second one
 * that says so.
 */
export const withAuditEvent = async <T>(
  event: NewAuditEvent,
  change: () => Promise<T>,
  hasFailed: (result: T) => boolean = () => false,
): Promise<T> => {
  await recordAuditEvent(event);
  try {
    const result = await change();
    if (hasFailed(result)) await recordFailedAuditEvent(event);
    return result;
  } catch (error: unknown) {
    await recordFailedAuditEvent(event);
    throw error;
  }
};
