import type { LoginOrigin } from '@/features/next-auth/login-audit/login-origin';
import { networkOf } from '@/features/next-auth/login-audit/login-origin';
import type {
  AuditAction,
  LoginDetails,
} from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import { SESSION_ENTITY } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import { recordLoginAddress } from '@/features/payload-cms/payload-cms/audit-log/login-addresses';
import { recordAuditEventIfPossible } from '@/features/payload-cms/payload-cms/audit-log/record-audit-event';
import { redis } from '@/lib/db/redis';
import { defineCounter } from '@/lib/telemetry/metrics';
import { createLogger } from '@/utils/server-logger';

const logger = createLogger('login-audit');

/** The person a session belongs to, as its entries name them. */
export interface SessionOwner {
  userId: string;
  userName: string;
  /** the roles they held when the entry was written */
  roles: string[];
  sessionId: string;
}

/** Keeps the full address of an entry apart, see `LoginAddress`; a failure is only logged. */
const keepAddress = async (eventId: string | undefined, ip: string | undefined): Promise<void> => {
  if (eventId === undefined || ip === undefined) return;
  await recordLoginAddress(eventId, ip).catch((error: unknown) => {
    logger.warn('Could not keep the address of a login entry', {
      error,
      'audit.event_id': eventId,
    });
  });
};

/**
 * Writes an entry about a session, and keeps the full address apart when there is one. A login
 * must never fail because of its entry, so a failure is only logged, by
 * `recordAuditEventIfPossible`.
 */
export const recordSessionEvent = async (
  action: Extract<
    AuditAction,
    | 'login'
    | 'admin-panel-opened'
    | 'logout'
    | 'session-ended'
    | 'login-reported'
    | 'session-revoked'
  >,
  owner: SessionOwner,
  login: LoginDetails,
  ip?: string,
): Promise<string | undefined> => {
  const eventId = await recordAuditEventIfPossible({
    actorId: owner.userId,
    actorName: owner.userName,
    actorRoles: owner.roles,
    channel: 'login',
    area: 'login',
    action,
    entity: SESSION_ENTITY,
    targetId: owner.sessionId,
    details: { login },
  });
  await keepAddress(eventId, ip);
  return eventId;
};

/** The details of an entry from where its request came from. */
export const loginDetailsOf = ({
  browser,
  os,
  userAgent,
  country,
  city,
  ip,
}: LoginOrigin): LoginDetails => ({
  browser,
  os,
  ...(userAgent === undefined ? {} : { userAgent }),
  ...(country === undefined ? {} : { country }),
  ...(city === undefined ? {} : { city }),
  ...(ip === undefined ? {} : { network: networkOf(ip) }),
});

/**
 * How many failed logins from one address, and from all of them, get an entry per hour. Anybody
 * can call the callback with a made-up code, so without a limit a scanner would fill the log; the
 * rest is counted by `auth_failed_logins_unrecorded_total`.
 */
const FAILED_PER_ADDRESS_AND_HOUR = 5;
const FAILED_PER_HOUR = 100;

const unrecordedFailures = defineCounter<{ limit: 'address' | 'all' }>({
  scope: 'login-audit',
  name: 'auth_failed_logins_unrecorded_total',
  description: 'Failed logins past the hourly limit of the audit log, by which limit they hit',
});

/** Counts one failed login and says whether it still gets an entry. */
const isWithinFailureLimit = async (ip: string | undefined): Promise<boolean> => {
  const hour = Math.floor(Date.now() / 3_600_000);
  const addressKey = `login-audit:failed:${ip ?? 'unknown'}:${hour}`;
  const allKey = `login-audit:failed:all:${hour}`;
  try {
    const results = await redis
      .multi()
      .incr(addressKey)
      .expire(addressKey, 3600)
      .incr(allKey)
      .expire(allKey, 3600)
      .exec();
    const forAddress = Number(results?.[0]?.[1] ?? 0);
    const forAll = Number(results?.[2]?.[1] ?? 0);
    if (forAddress > FAILED_PER_ADDRESS_AND_HOUR) {
      unrecordedFailures.add(1, { limit: 'address' });
      return false;
    }
    if (forAll > FAILED_PER_HOUR) {
      unrecordedFailures.add(1, { limit: 'all' });
      return false;
    }
    return true;
  } catch (error: unknown) {
    // without Redis there is no count; a failed login is rare enough to keep then
    logger.debug('Could not count a failed login', { error });
    return true;
  }
};

/** What is known of a login that failed: no person, maybe not even a code. */
export interface FailedLogin {
  origin: LoginOrigin;
  /** what Auth.js called the error, or `aborted` when Cevi.DB sent an error back */
  failure: string;
  /** the OAuth error Cevi.DB answered with, like `access_denied` */
  oauthError?: string | undefined;
}

/** Writes an entry about a failed login, within the hourly limits. */
export const recordFailedLogin = async ({
  origin,
  failure,
  oauthError,
}: FailedLogin): Promise<void> => {
  if (!(await isWithinFailureLimit(origin.ip))) return;
  const eventId = await recordAuditEventIfPossible({
    actorId: null,
    actorName: '',
    actorRoles: [],
    channel: 'login',
    area: 'login',
    action: 'login-failed',
    entity: SESSION_ENTITY,
    details: {
      login: {
        ...loginDetailsOf(origin),
        failure,
        ...(oauthError === undefined ? {} : { oauthError }),
      },
    },
  });
  await keepAddress(eventId, origin.ip);
};
