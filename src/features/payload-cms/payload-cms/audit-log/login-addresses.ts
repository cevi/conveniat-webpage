import prisma from '@/lib/db/prisma';
import { createLogger } from '@/utils/server-logger';

const logger = createLogger('audit-log');

/**
 * How long the full IP address of a login stays, as long as GitHub shows it in its security log.
 * The entry keeps the network for the two years of the audit log.
 */
export const LOGIN_ADDRESS_DAYS = 90;

/** Keeps the full IP address of a login entry for `LOGIN_ADDRESS_DAYS`. */
export const recordLoginAddress = async (auditEventId: string, ip: string): Promise<void> => {
  await prisma.loginAddress.create({ data: { auditEventId, ip } });
};

/**
 * The full IP addresses of the entries that still have one, by the id of the entry. Without an
 * answer, as before the migration ran on a stack, the entries show their network only.
 */
export const findLoginAddresses = async (
  auditEventIds: readonly string[],
): Promise<Map<string, string>> => {
  if (auditEventIds.length === 0) return new Map();
  try {
    const found = await prisma.loginAddress.findMany({
      where: { auditEventId: { in: [...new Set(auditEventIds)] } },
    });
    return new Map(found.map(({ auditEventId, ip }) => [auditEventId, ip]));
  } catch (error: unknown) {
    logger.warn('Could not read the IP addresses of login entries', { error });
    return new Map();
  }
};

/** Deletes the addresses older than `LOGIN_ADDRESS_DAYS`; returns how many. */
export const deleteOldLoginAddresses = async (now: Date): Promise<number> => {
  const cutoff = new Date(now.getTime() - LOGIN_ADDRESS_DAYS * 24 * 60 * 60 * 1000);
  const { count } = await prisma.loginAddress.deleteMany({ where: { createdAt: { lt: cutoff } } });
  return count;
};
