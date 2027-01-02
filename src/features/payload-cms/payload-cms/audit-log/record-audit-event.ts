import { getActingRoles } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { recordAuditAddresses } from '@/features/payload-cms/payload-cms/audit-log/audit-addresses';
import type {
  AuditActor,
  AuditArea,
  AuditOutcome,
  NewAuditEvent,
  RequestOrigin,
} from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import {
  clientAddressOf,
  networkOf,
  USER_AGENT_LENGTH,
} from '@/features/payload-cms/payload-cms/audit-log/request-origin';
import { mcpKeyIdOf } from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-key-context';
import prisma from '@/lib/db/prisma';
import type { Prisma } from '@/lib/prisma/client';
import { defineCounter } from '@/lib/telemetry/metrics';
import { formatUserFullName } from '@/utils/format-user-name';
import { createLogger } from '@/utils/server-logger';
import { isSpanContextValid, trace } from '@opentelemetry/api';
import { randomBytes } from 'node:crypto';
import type { PayloadRequest } from 'payload';

const logger = createLogger('audit-log');

/**
 * The copy of every entry that leaves the host, to Loki. Always at `info`, whatever `LOG_LEVEL`
 * says, because it is the second record of the log and not a line for debugging.
 */
const copyLogger = createLogger('audit-log.event', { level: 'info' });

const failedWrites = defineCounter<{ area: AuditArea }>({
  scope: 'audit-log',
  name: 'audit_log_write_failures_total',
  description: 'Entries of the audit log that could not be written',
});

/** Where a request came from, as it arrives; see `RequestOrigin`. */
export const requestOriginOf = (headers: Pick<Headers, 'get'> | undefined): RequestOrigin => {
  if (headers === undefined) return {};
  const ip = clientAddressOf(headers);
  const userAgent = headers.get('user-agent')?.slice(0, USER_AGENT_LENGTH) ?? '';
  return {
    ...(ip === undefined ? {} : { ip }),
    ...(userAgent === '' ? {} : { userAgent }),
  };
};

/** The person behind a request, as an entry keeps them, and where the request came from. */
export const auditActorOf = ({
  user,
  payloadAPI,
  context,
  headers,
}: Pick<PayloadRequest, 'context' | 'payloadAPI' | 'user'> &
  Partial<Pick<PayloadRequest, 'headers'>>): AuditActor & { origin: RequestOrigin } => ({
  actorId: user ? String(user.id) : null,
  actorName:
    user && 'fullName' in user && typeof user.fullName === 'string'
      ? formatUserFullName(user.fullName, user.nickname ?? undefined)
      : '',
  actorRoles: getActingRoles(user),
  // `MCP` is set by the plugin, outside the values Payload types. Our own tools write through the
  // local API, and hand the key on in the context.
  channel:
    (payloadAPI as string) === 'MCP' || mcpKeyIdOf({ context }) !== undefined ? 'mcp' : 'admin',
  origin: requestOriginOf(headers),
});

/** An entry could not be written, so what it announces was not done either. */
export class AuditLogUnavailableError extends Error {
  override name = 'AuditLogUnavailableError';
}

/**
 * A UUID of version 7, which starts with the time, like the ids Prisma gives the table. Made here
 * so that the copy in Loki and the full address carry the id of the row.
 */
export const uuidv7 = (now = Date.now()): string => {
  const bytes = randomBytes(16);
  bytes.writeUIntBE(now, 0, 6);
  bytes[6] = 0x70 | ((bytes[6] ?? 0) & 0x0f);
  bytes[8] = 0x80 | ((bytes[8] ?? 0) & 0x3f);
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

const currentTraceId = (): string | undefined => {
  const context = trace.getActiveSpan()?.spanContext();
  return context !== undefined && isSpanContextValid(context) ? context.traceId : undefined;
};

type AuditRow = Omit<NewAuditEvent, 'details' | 'origin' | 'targetId' | 'targetName'> & {
  id: string;
  createdAt: Date;
  outcome: AuditOutcome;
  targetId?: string;
  targetName?: string;
  traceId?: string;
  details: Prisma.InputJsonObject;
};

/** An entry as it is written, and the full address that goes apart. */
interface PreparedEntry {
  row: AuditRow;
  ip: string | undefined;
}

const prepare = (event: NewAuditEvent, outcome: AuditOutcome): PreparedEntry => {
  const { details = {}, origin = {}, ...rest } = event;
  const now = new Date();
  const traceId = currentTraceId();
  // a login keeps where it came from in `login`, with its place
  const originDetails =
    details.login === undefined && (origin.ip !== undefined || origin.userAgent !== undefined)
      ? {
          origin: {
            ...(origin.ip === undefined ? {} : { network: networkOf(origin.ip) }),
            ...(origin.userAgent === undefined ? {} : { userAgent: origin.userAgent }),
          },
        }
      : {};
  return {
    row: {
      ...rest,
      id: uuidv7(now.getTime()),
      createdAt: now,
      outcome,
      ...(traceId === undefined ? {} : { traceId }),
      details: { ...details, ...originDetails },
    },
    ip: origin.ip,
  };
};

/**
 * Sends the entry to Loki: ids, counts, names of fields and the full address, without the typed
 * explanation. Loki keeps it for less time than `AUDIT_ADDRESS_DAYS`.
 */
const copyToLoki = ({ row: { details, ...row }, ip }: PreparedEntry): void => {
  const { ids, ...rest } = details;
  const kept = Object.fromEntries(Object.entries(rest).filter(([key]) => key !== 'note'));
  copyLogger.info('Audit event', {
    'audit.id': row.id,
    'audit.area': row.area,
    'audit.action': row.action,
    'audit.outcome': row.outcome,
    'audit.channel': row.channel,
    'audit.entity': row.entity,
    'audit.target_id': row.targetId,
    'audit.ids': Array.isArray(ids) ? ids.join(',') : undefined,
    'audit.details': JSON.stringify(kept),
    'user.id': row.actorId,
    'user.roles': row.actorRoles.join(','),
    'client.address': ip,
  });
};

const reportFailure = (rows: readonly AuditRow[], error: unknown): void => {
  for (const row of rows) failedWrites.add(1, { area: row.area });
  const [first] = rows;
  logger.error('Could not write an entry of the audit log', {
    error,
    'audit.entries': rows.length,
    'audit.id': first?.id,
    'audit.area': first?.area,
    'audit.action': first?.action,
    'audit.entity': first?.entity,
    'audit.target_id': first?.targetId,
    'user.id': first?.actorId,
  });
};

/** Keeps the full addresses of entries that were written; a failure costs only the address. */
const keepAddresses = async (entries: readonly PreparedEntry[]): Promise<void> => {
  const addresses = entries.flatMap(({ row, ip }) =>
    ip === undefined ? [] : [{ auditEventId: row.id, ip }],
  );
  await recordAuditAddresses(addresses).catch((error: unknown) => {
    logger.warn('Could not keep the addresses of entries of the audit log', {
      error,
      'audit.entries': addresses.length,
    });
  });
};

/** Writes an entry and answers with its id. */
const write = async (event: NewAuditEvent, outcome: AuditOutcome): Promise<string> => {
  const entry = prepare(event, outcome);
  copyToLoki(entry);
  try {
    await prisma.auditEvent.create({ data: entry.row });
  } catch (error: unknown) {
    reportFailure([entry.row], error);
    throw new AuditLogUnavailableError('The audit log is not available', { cause: error });
  }
  await keepAddresses([entry]);
  return entry.row.id;
};

/** Writes an entry and throws if it cannot: for what must not happen unrecorded. */
export const recordAuditEvent = async (
  event: NewAuditEvent,
  outcome: AuditOutcome = 'done',
): Promise<string> => write(event, outcome);

/**
 * Writes an entry, or logs that it could not: for what has happened already. Answers with the id
 * of the entry, if it was written.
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
