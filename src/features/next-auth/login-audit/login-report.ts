import { endAdminSessionsOfAppSession } from '@/features/next-auth/admin-mode/admin-sessions';
import type { SessionOwner } from '@/features/next-auth/login-audit/login-events';
import { recordSessionEvent } from '@/features/next-auth/login-audit/login-events';
import type { LoginFacts } from '@/features/next-auth/login-audit/login-notification-texts';
import type { LoginOrigin } from '@/features/next-auth/login-audit/login-origin';
import { readLoginReportToken } from '@/features/next-auth/login-audit/login-report-token';
import { alertFullAdmins, loginFactsOf } from '@/features/next-auth/login-audit/login-watch';
import { revokeSession } from '@/features/next-auth/login-audit/revoked-sessions';
import type { LoginDetails } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import { findLoginAddresses } from '@/features/payload-cms/payload-cms/audit-log/login-addresses';
import prisma from '@/lib/db/prisma';
import { redis } from '@/lib/db/redis';
import type { Locale } from '@/types/types';
import { createLogger } from '@/utils/server-logger';
import type { Payload } from 'payload';

const logger = createLogger('login-audit');

const REPORTED_KEY_PREFIX = 'login-report:';

/** A report outlives the link it came through. */
const REPORTED_SECONDS = 30 * 24 * 60 * 60;

const REPORT_LOCK_KEY_PREFIX = 'login-report-lock:';

/** Longer than a report takes, short enough that a retry after a failure works. */
const REPORT_LOCK_SECONDS = 60;

/** A login a notification was about, as its entry in the audit log has it. */
interface ReportableLogin extends SessionOwner {
  eventId: string;
  origin: LoginOrigin;
  at: Date;
}

const findLogin = async (token: string | undefined): Promise<ReportableLogin | undefined> => {
  const eventId = readLoginReportToken(token);
  if (eventId === undefined) return undefined;
  const event = await prisma.auditEvent.findFirst({
    where: { id: eventId, area: 'login', action: 'login' },
  });
  if (event === null || event.actorId === null || event.targetId === null) return undefined;
  const { login = {} } = event.details as { login?: LoginDetails };
  // the link works for 14 days, the address stays for 90
  const addresses = await findLoginAddresses([eventId]);
  const ip = addresses.get(eventId);
  return {
    eventId,
    userId: event.actorId,
    userName: event.actorName,
    roles: event.actorRoles,
    sessionId: event.targetId,
    at: event.createdAt,
    origin: {
      browser: login.browser ?? 'other',
      os: login.os ?? 'other',
      ...(login.country === undefined ? {} : { country: login.country }),
      ...(login.city === undefined ? {} : { city: login.city }),
      ...(ip === undefined ? {} : { ip }),
    },
  };
};

/** What the page of a link shows. */
export interface LoginReportView {
  facts: LoginFacts;
  isReported: boolean;
}

/** The login a link is about, or undefined for a link that is wrong or too old. */
export const getLoginReport = async (
  token: string | undefined,
  locale: Locale,
): Promise<LoginReportView | undefined> => {
  const login = await findLogin(token);
  if (login === undefined) return undefined;
  const isReported = (await redis.exists(`${REPORTED_KEY_PREFIX}${login.eventId}`)) === 1;
  return { facts: loginFactsOf(login, locale), isReported };
};

/**
 * Ends the session of a reported login and its admin mode, records the report and alerts the full
 * admins.
 */
const reportOnce = async (payload: Payload, login: ReportableLogin): Promise<void> => {
  const reportedKey = `${REPORTED_KEY_PREFIX}${login.eventId}`;
  if ((await redis.exists(reportedKey)) === 1) return;

  logger.warn('A login was reported as not their own by its owner', {
    'user.id': login.userId,
    'auth.session_id': login.sessionId,
    'audit.event_id': login.eventId,
  });
  // the flag comes last, so a report that stopped halfway counts as none and the owner's retry
  // does it all again
  await revokeSession(login.sessionId);
  await endAdminSessionsOfAppSession(login.sessionId, 'reported');
  await recordSessionEvent('login-reported', login, {});
  await recordSessionEvent('session-revoked', login, { reason: 'revoked' });
  await redis.set(reportedKey, '1', 'EX', REPORTED_SECONDS);
  try {
    await alertFullAdmins(payload, login, ['reported']);
  } catch (error: unknown) {
    // the session is ended and the report recorded: a retry would only write both twice
    logger.error('Could not alert the full admins of a reported login', {
      error,
      'audit.event_id': login.eventId,
    });
  }
};

/**
 * Reports a login as not the person's own: writes the report to the audit log, ends the session
 * the login started on every replica, and alerts the full admins. A second report of the same
 * login does nothing.
 *
 * @returns whether the link named a login
 */
export const reportLogin = async (
  payload: Payload,
  token: string | undefined,
): Promise<boolean> => {
  const login = await findLogin(token);
  if (login === undefined) return false;
  // a short lock against a double click; it runs out by itself if this server stops halfway
  const lockKey = `${REPORT_LOCK_KEY_PREFIX}${login.eventId}`;
  const isLocked = (await redis.set(lockKey, '1', 'EX', REPORT_LOCK_SECONDS, 'NX')) === 'OK';
  if (!isLocked) return true;
  try {
    await reportOnce(payload, login);
  } finally {
    await redis.del(lockKey);
  }
  return true;
};
