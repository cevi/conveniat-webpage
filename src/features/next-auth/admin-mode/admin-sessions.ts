import { environmentVariables } from '@/config/environment-variables';
import type { AdminModeActor } from '@/features/next-auth/admin-mode/admin-mode-events';
import { recordAdminModeEvent } from '@/features/next-auth/admin-mode/admin-mode-events';
import type { AdminSessionEndReason } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import prisma from '@/lib/db/prisma';
import { redis } from '@/lib/db/redis';
import { defineCounter } from '@/lib/telemetry/metrics';
import { createLogger } from '@/utils/server-logger';

/*
Admin mode is a session on the server, next to the Auth.js session of the app: a row of
`AdminSession` in Postgres, whose id the Auth.js token of the login that started it carries. The
token alone gives nothing; each request asks this module whether its row is still open, so a
session ends on every replica at once, whoever ends it.

Redis keeps an open row until it runs out, so a request with admin mode reads Redis and nothing
else; a request without it reads nothing. A row Redis does not have comes from Postgres, and when
Postgres cannot answer either the request has no admin mode: it fails closed. A row found closed is
remembered as closed for a minute, so a token that still carries its id does not reach Postgres on
every request.
*/

const logger = createLogger('admin-mode');

const CACHE_KEY_PREFIX = 'auth:admin-session:';

/** How often the last use of an open session is written. */
const TOUCH_INTERVAL_MS = 60 * 1000;

/** How long a closed session is known closed on a replica without asking again. */
const CLOSED_MEMORY_MS = 60 * 1000;

const lifetimeMs = (): number => environmentVariables.ADMIN_MODE_HOURS * 60 * 60 * 1000;
const idleMs = (): number => environmentVariables.ADMIN_MODE_IDLE_MINUTES * 60 * 1000;

/** What a request needs to know of an open admin session. */
export interface OpenAdminSession {
  id: string;
  userId: string;
  userName: string;
  appSessionId: string;
  /** milliseconds */
  expires: number;
  /** milliseconds */
  lastUsedAt: number;
  country?: string;
}

/** Who the token that carries an admin session id belongs to. */
export interface AdminSessionHolder {
  userId: string;
  appSessionId: string;
}

/** The person an admin session is opened for. */
export interface AdminSessionOwner extends AdminSessionHolder {
  userName: string;
}

const startedCounter = defineCounter({
  scope: 'admin-mode',
  name: 'auth_admin_sessions_started_total',
  description: 'Admin sessions started by a Cevi.DB login',
});

const endedCounter = defineCounter<{ reason: AdminSessionEndReason }>({
  scope: 'admin-mode',
  name: 'auth_admin_sessions_ended_total',
  description: 'Admin sessions ended, by why',
});

const refusedCounter = defineCounter<{ why: 'closed' | 'foreign' | 'unavailable' }>({
  scope: 'admin-mode',
  name: 'auth_admin_session_refusals_total',
  description:
    'Requests whose token named an admin session that did not count: closed, of another session, or not readable',
});

/** Sessions found closed, and when; pruned as it grows. */
const closedAt = new Map<string, number>();

const rememberClosed = (id: string, now: number): void => {
  if (closedAt.size >= 5000) {
    for (const [key, time] of closedAt) {
      if (now - time >= CLOSED_MEMORY_MS) closedAt.delete(key);
    }
  }
  closedAt.set(id, now);
};

const isKnownClosed = (id: string, now: number): boolean => {
  const time = closedAt.get(id);
  return time !== undefined && now - time < CLOSED_MEMORY_MS;
};

const cacheKey = (id: string): string => `${CACHE_KEY_PREFIX}${id}`;

const writeCache = async (session: OpenAdminSession): Promise<void> => {
  const seconds = Math.ceil((session.expires - Date.now()) / 1000);
  if (seconds <= 0) return;
  await redis.set(cacheKey(session.id), JSON.stringify(session), 'EX', seconds);
};

const readCache = async (id: string): Promise<OpenAdminSession | undefined> => {
  const value = await redis.get(cacheKey(id));
  return value === null ? undefined : (JSON.parse(value) as OpenAdminSession);
};

/** Drops a session from Redis; a failure is logged, Postgres still says it is closed. */
const forgetCache = async (id: string): Promise<void> => {
  try {
    await redis.del(cacheKey(id));
  } catch (error: unknown) {
    logger.warn('Could not drop an ended admin session from Redis', {
      error,
      'auth.admin_session_id': id,
    });
  }
};

/**
 * Opens an admin session for the app session a login just started. Throws when Postgres cannot
 * store it: the login then goes on without admin mode, see the `jwt` callback.
 */
export const startAdminSession = async (owner: AdminSessionOwner): Promise<string> => {
  const now = Date.now();
  const row = await prisma.adminSession.create({
    data: {
      userId: owner.userId,
      userName: owner.userName,
      appSessionId: owner.appSessionId,
      expires: new Date(now + lifetimeMs()),
    },
  });
  startedCounter.add(1);
  await writeCache({
    id: row.id,
    userId: row.userId,
    userName: row.userName,
    appSessionId: row.appSessionId,
    expires: row.expires.getTime(),
    lastUsedAt: row.lastUsedAt.getTime(),
  }).catch((error: unknown) => {
    logger.warn('Could not keep a new admin session in Redis', {
      error,
      'auth.admin_session_id': row.id,
    });
  });
  return row.id;
};

/**
 * Closes an admin session and records why, once: a session that is already closed stays as it
 * was.
 *
 * @param endedBy - the full admin who ended somebody else's session; else the entry names the
 *   owner
 * @returns whether this call closed it
 */
export const endAdminSession = async (
  id: string,
  reason: AdminSessionEndReason,
  endedBy?: AdminModeActor,
): Promise<boolean> => {
  const { count } = await prisma.adminSession.updateMany({
    where: { id, endedAt: null },
    data: { endedAt: new Date(), endReason: reason },
  });
  closedAt.delete(id);
  rememberClosed(id, Date.now());
  await forgetCache(id);
  if (count === 0) return false;
  endedCounter.add(1, { reason });
  const row = await prisma.adminSession.findUnique({
    where: { id },
    select: { userId: true, userName: true, appSessionId: true },
  });
  if (row !== null) {
    await recordAdminModeEvent('admin-mode-ended', row, { adminModeEnd: reason }, endedBy);
  }
  return true;
};

/** Closes every open admin session of an app session, as at its logout or after a report. */
export const endAdminSessionsOfAppSession = async (
  appSessionId: string,
  reason: AdminSessionEndReason,
): Promise<void> => {
  const open = await prisma.adminSession.findMany({
    where: { appSessionId, endedAt: null },
    select: { id: true },
  });
  for (const { id } of open) await endAdminSession(id, reason);
};

/** Closes every open admin session of a person, whom a full admin blocks. */
export const endAdminSessionsOfUser = async (
  userId: string,
  endedBy: AdminModeActor,
): Promise<void> => {
  const open = await prisma.adminSession.findMany({
    where: { userId, endedAt: null },
    select: { id: true },
  });
  for (const { id } of open) await endAdminSession(id, 'revoked', endedBy);
};

const readRow = async (id: string): Promise<OpenAdminSession | 'closed'> => {
  const row = await prisma.adminSession.findUnique({ where: { id } });
  if (row?.endedAt !== null) return 'closed';
  return {
    id: row.id,
    userId: row.userId,
    userName: row.userName,
    appSessionId: row.appSessionId,
    expires: row.expires.getTime(),
    lastUsedAt: row.lastUsedAt.getTime(),
    ...(row.country === null ? {} : { country: row.country }),
  };
};

/** Why an open row no longer counts, if it does not. */
const lapseOf = (session: OpenAdminSession, now: number): AdminSessionEndReason | undefined => {
  if (session.expires <= now) return 'expired';
  if (session.lastUsedAt + idleMs() <= now) return 'idle';
  return undefined;
};

/** Writes the last use; a failure only costs the idle time. */
const touch = async (session: OpenAdminSession, now: number): Promise<void> => {
  const touched = { ...session, lastUsedAt: now };
  try {
    await writeCache(touched);
    await prisma.adminSession.update({
      where: { id: session.id },
      data: { lastUsedAt: new Date(now) },
    });
  } catch (error: unknown) {
    logger.warn('Could not note the use of an admin session', {
      error,
      'auth.admin_session_id': session.id,
    });
  }
};

/**
 * The admin session a token names, if it is open, belongs to this token, and neither ran out nor
 * lay unused too long. Counts as a use of it, which is written at most once a minute, after the
 * answer; `onUse` runs then too. Without an answer from Redis and Postgres there is none.
 */
export const findOpenAdminSession = async (
  id: string,
  holder: AdminSessionHolder,
  onUse?: (session: OpenAdminSession) => Promise<void>,
): Promise<OpenAdminSession | undefined> => {
  const now = Date.now();
  if (isKnownClosed(id, now)) return undefined;

  let session: OpenAdminSession | 'closed';
  try {
    session =
      (await readCache(id).catch((error: unknown): undefined => {
        logger.debug('Could not read an admin session from Redis', { error });
      })) ?? (await readRow(id));
  } catch (error: unknown) {
    refusedCounter.add(1, { why: 'unavailable' });
    logger.error('Could not read an admin session, the request goes on without admin mode', {
      error,
      'auth.admin_session_id': id,
    });
    return undefined;
  }

  if (session === 'closed') {
    refusedCounter.add(1, { why: 'closed' });
    rememberClosed(id, now);
    return undefined;
  }
  if (session.userId !== holder.userId || session.appSessionId !== holder.appSessionId) {
    refusedCounter.add(1, { why: 'foreign' });
    logger.warn('A token named an admin session of another session', {
      'auth.admin_session_id': id,
      'auth.session_id': holder.appSessionId,
    });
    return undefined;
  }
  const lapse = lapseOf(session, now);
  if (lapse !== undefined) {
    refusedCounter.add(1, { why: 'closed' });
    await endAdminSession(id, lapse).catch((error: unknown) => {
      rememberClosed(id, now);
      logger.warn('Could not close an admin session that ran out', {
        error,
        'auth.admin_session_id': id,
      });
    });
    return undefined;
  }
  if (now - session.lastUsedAt >= TOUCH_INTERVAL_MS) {
    const used = session;
    void touch(used, now).then(() => onUse?.(used));
  }
  return session;
};

/** An open admin session as the list in the admin panel shows it. */
export interface ListedAdminSession {
  id: string;
  userId: string;
  userName: string;
  createdAt: Date;
  lastUsedAt: Date;
  /** The absolute end, as the session's `admin_mode_until` has it. */
  expires: Date;
  /** The earlier of the absolute end and the end by idle time. */
  endsAt: Date;
  country?: string;
}

/**
 * The admin sessions that still count, newest first: not closed, not run out and not unused for
 * too long. A row that lapsed but was not closed yet is left out, it closes at its next use.
 *
 * @param userId - only the sessions of this person; without it everybody's
 */
export const listOpenAdminSessions = async (userId?: string): Promise<ListedAdminSession[]> => {
  const now = Date.now();
  const rows = await prisma.adminSession.findMany({
    where: {
      endedAt: null,
      expires: { gt: new Date(now) },
      lastUsedAt: { gt: new Date(now - idleMs()) },
      ...(userId === undefined ? {} : { userId }),
    },
    orderBy: { createdAt: 'desc' },
  });
  return rows.map((row) => ({
    id: row.id,
    userId: row.userId,
    userName: row.userName,
    createdAt: row.createdAt,
    lastUsedAt: row.lastUsedAt,
    expires: row.expires,
    endsAt: new Date(Math.min(row.expires.getTime(), row.lastUsedAt.getTime() + idleMs())),
    ...(row.country === null ? {} : { country: row.country }),
  }));
};

/** The owner of an admin session, open or not; nothing for an id that is not known. */
export const findAdminSessionOwner = async (id: string): Promise<string | undefined> => {
  const row = await prisma.adminSession.findUnique({ where: { id }, select: { userId: true } });
  return row?.userId;
};

/** Notes the country of the login that started a session, once the login entry knows it. */
export const noteAdminSessionCountry = async (id: string, country: string): Promise<void> => {
  await prisma.adminSession.update({ where: { id }, data: { country } });
  const cached = await readCache(id).catch((): undefined => {});
  if (cached !== undefined) await writeCache({ ...cached, country });
};

/** How many days a session is kept after it ran out. */
export const ADMIN_SESSION_RETENTION_DAYS = 90;

/**
 * Deletes the sessions that ran out more than `ADMIN_SESSION_RETENTION_DAYS` ago. A session ends
 * at the latest when it runs out, so each is kept at least that long after its end.
 */
export const deleteOldAdminSessions = async (now: Date): Promise<number> => {
  const cutoff = new Date(now.getTime() - ADMIN_SESSION_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const { count } = await prisma.adminSession.deleteMany({ where: { expires: { lt: cutoff } } });
  return count;
};
