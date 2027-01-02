import prisma from '@/lib/db/prisma';
import { createLogger } from '@/utils/server-logger';

const logger = createLogger('audit-log');

/**
 * How long the full IP address of an entry stays, as long as GitHub shows it in its security log.
 * The entry keeps the network for the two years of the audit log.
 */
export const AUDIT_ADDRESS_DAYS = 90;

/** Keeps the full IP addresses of entries for `AUDIT_ADDRESS_DAYS`, in one insert. */
export const recordAuditAddresses = async (
  addresses: readonly { auditEventId: string; ip: string }[],
): Promise<void> => {
  if (addresses.length === 0) return;
  await prisma.auditAddress.createMany({ data: [...addresses] });
};

/**
 * The full IP addresses of the entries that still have one, by the id of the entry. Without an
 * answer, as before the migration ran on a stack, the entries show their network only.
 */
export const findAuditAddresses = async (
  auditEventIds: readonly string[],
): Promise<Map<string, string>> => {
  if (auditEventIds.length === 0) return new Map();
  try {
    const found = await prisma.auditAddress.findMany({
      where: { auditEventId: { in: [...new Set(auditEventIds)] } },
    });
    return new Map(found.map(({ auditEventId, ip }) => [auditEventId, ip]));
  } catch (error: unknown) {
    logger.warn('Could not read the IP addresses of entries', { error });
    return new Map();
  }
};

/** Deletes the addresses older than `AUDIT_ADDRESS_DAYS`; returns how many. */
export const deleteOldAuditAddresses = async (now: Date): Promise<number> => {
  const cutoff = new Date(now.getTime() - AUDIT_ADDRESS_DAYS * 24 * 60 * 60 * 1000);
  const { count } = await prisma.auditAddress.deleteMany({ where: { createdAt: { lt: cutoff } } });
  return count;
};
