import prisma from '@/lib/db/prisma';
import type { ElsConnection, ElsResponse } from '@/lib/els-webhook/els-connection';
import { postToEls, readElsConnection } from '@/lib/els-webhook/els-connection';
import { readEmergencyPayload } from '@/lib/els-webhook/emergency-payload';
import type { Prisma } from '@/lib/prisma/client';
import { readFeatureFlag } from '@/lib/read-feature-flags';
import { createLogger } from '@/utils/server-logger';

/**
 * Sends the emergency alerts to the Einsatzleitsystem (ELS) of the Einsatzzentrale, next to the
 * call and the alarm in the app, which do not depend on it.
 *
 * Every change of an alert raises the revision of its `EmergencyWebhook` row, in the transaction
 * that makes the change. The body is read from the chat when it is sent, so every send carries
 * the whole known state under the same `externalId`, and the ELS takes a repeat as harmless.
 *
 * Who sends:
 *
 * - The replica that changed the alert, right after the commit and without anybody waiting for
 *   it, and again after 5, 15 and 30 seconds when that fails.
 * - The `sendElsWebhooks` Payload task, every minute on one replica: it sends whatever is due,
 *   picks up the rows of a replica that stopped, and calls `/api/v1/verbindung` as the sign of
 *   life the ELS watches for.
 *
 * Nothing is sent, the sign of life included, while `elsWebhookEnabled` is off or the deployment
 * has no `ELS_WEBHOOK_URL` and `ELS_WEBHOOK_TOKEN`. Rows left due then go out once it is back on.
 */
const logger = createLogger('els-webhook');

/** Rows claimed at once. Alerts come one at a time; this only bounds a backlog. */
const BATCH_SIZE = 10;

/** How long a claimed row belongs to its sender: well above one attempt of 5 seconds. */
const LEASE_SECONDS = 60;

/** The delays the ELS asks for after the first, second and third failed attempt. */
const SHORT_RETRY_DELAYS_MS = [5000, 15_000, 30_000] as const;
const RETRY_EVERY_MS = 60_000;

/**
 * Failed attempts at one revision before it is given up. The ELS asks for at least a day; the
 * minute task makes the later attempts, and a minute between them is the least, so this is a day
 * at the very least.
 */
export const MAX_ATTEMPTS = SHORT_RETRY_DELAYS_MS.length + (24 * 60 * 60 * 1000) / RETRY_EVERY_MS;

/** How long to wait after the given number of failed attempts. */
export const retryDelayMs = (failedAttempts: number): number =>
  SHORT_RETRY_DELAYS_MS[failedAttempts - 1] ?? RETRY_EVERY_MS;

interface ElsWebhookState {
  /** the loop sending due rows in this process, which every kick joins */
  draining: Promise<void> | undefined;
  kickedWhileDraining: boolean;
  /**
   * The ELS refused the token. It does not change without a restart, so this process sends
   * nothing more; the alerts stay due and go out after the restart with the new token.
   */
  tokenRejected: boolean;
  /** the latest answer to the sign of life, so a lasting failure is logged once */
  heartbeat: 'unknown' | 'answered' | 'not_supported' | 'failing';
}

/**
 * On `globalThis`, so the tRPC routes and the Payload task share one loop and one state also
 * where the server bundles this module more than once.
 */
const globalForElsWebhook = globalThis as unknown as {
  elsWebhookState: ElsWebhookState | undefined;
};

const state = (): ElsWebhookState =>
  (globalForElsWebhook.elsWebhookState ??= {
    draining: undefined,
    kickedWhileDraining: false,
    tokenRejected: false,
    heartbeat: 'unknown',
  });

/** The connection to send over, or undefined while the webhook is off for this deployment. */
const activeConnection = async (): Promise<ElsConnection | undefined> => {
  if (!(await readFeatureFlag('elsWebhookEnabled'))) return undefined;
  return readElsConnection();
};

const noteTokenRejected = (): void => {
  if (state().tokenRejected) return;
  state().tokenRejected = true;
  logger.error('The ELS refused the token, nothing more is sent to it until this server restarts');
};

/**
 * Marks an alert as changed, inside the transaction that changes it, and has it sent once that
 * transaction commits. Does nothing while the webhook is off.
 *
 * Never fails the alert: the write runs in a savepoint, so an error here, like a deployment
 * whose database lacks the table, rolls back this write alone and leaves the transaction usable.
 *
 * @param transaction The transaction of the procedure that changes the alert.
 * @param chatId The alert's chat.
 * @param afterCommit The procedure's `ctx.afterTransactionCommit`.
 */
export const queueAlertForEls = async (
  transaction: Prisma.TransactionClient,
  chatId: string,
  afterCommit: (callback: () => void) => void,
): Promise<void> => {
  if ((await activeConnection()) === undefined) return;
  await transaction.$executeRaw`SAVEPOINT els_webhook`;
  try {
    const now = new Date();
    await transaction.emergencyWebhook.upsert({
      where: { chatId },
      create: { chatId, nextAttemptAt: now },
      update: { revision: { increment: 1 }, attempts: 0, nextAttemptAt: now },
    });
    await transaction.$executeRaw`RELEASE SAVEPOINT els_webhook`;
  } catch (error) {
    await transaction.$executeRaw`ROLLBACK TO SAVEPOINT els_webhook`;
    logger.error('Could not queue an alert for the ELS', { error, 'chat.id': chatId });
    return;
  }
  afterCommit(kickElsWebhook);
};

/** Starts sending due alerts in the background, or has the loop already at it look again. */
export function kickElsWebhook(): void {
  drainElsWebhook().catch((error: unknown) => {
    logger.error('Sending the alerts to the ELS failed', { error });
  });
}

interface ClaimedAlert {
  chatId: string;
  revision: number;
  attempts: number;
}

/**
 * Takes up to {@link BATCH_SIZE} due rows for this sender. `SKIP LOCKED` passes over rows another
 * replica is claiming at the same moment, and the lease keeps them from it until this attempt
 * is written back. Prisma stores UTC without a zone, so `now()` is converted explicitly.
 */
const claimDueAlerts = async (): Promise<ClaimedAlert[]> =>
  prisma.$queryRaw<ClaimedAlert[]>`
    UPDATE "EmergencyWebhook"
    SET "leaseUntil" = timezone('UTC', now()) + make_interval(secs => ${LEASE_SECONDS})
    WHERE "chatId" IN (
      SELECT "chatId" FROM "EmergencyWebhook"
      WHERE "sentRevision" < "revision"
        AND "nextAttemptAt" <= timezone('UTC', now())
        AND ("leaseUntil" IS NULL OR "leaseUntil" < timezone('UTC', now()))
      ORDER BY "nextAttemptAt"
      LIMIT ${BATCH_SIZE}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING "chatId", "revision", "attempts"`;

/**
 * Records that the claimed revision is done with: accepted, or given up. A revision raised in
 * the meantime stays due, and its change already set the row to be sent at once.
 */
const markDone = async (alert: ClaimedAlert): Promise<void> => {
  await prisma.$executeRaw`
    UPDATE "EmergencyWebhook"
    SET "sentRevision" = GREATEST("sentRevision", ${alert.revision}),
        "attempts" = CASE WHEN "revision" = ${alert.revision} THEN 0 ELSE "attempts" END,
        "leaseUntil" = NULL,
        "updatedAt" = timezone('UTC', now())
    WHERE "chatId" = ${alert.chatId}`;
};

/** Hands the row back without counting an attempt, for a send that did not happen. */
const releaseLease = async (alert: ClaimedAlert): Promise<void> => {
  await prisma.emergencyWebhook.updateMany({
    where: { chatId: alert.chatId },
    data: { leaseUntil: null },
  });
};

let retryTimer: ReturnType<typeof setTimeout> | undefined;

/** Kicks the loop once the next short retry is due; the minute task covers the longer ones. */
const kickAfter = (delayMs: number): void => {
  if (retryTimer !== undefined) clearTimeout(retryTimer);
  retryTimer = setTimeout(() => {
    retryTimer = undefined;
    kickElsWebhook();
  }, delayMs);
  retryTimer.unref();
};

/** Counts a failed attempt and schedules the next, or gives the revision up after a day. */
const scheduleRetry = async (alert: ClaimedAlert, response: ElsResponse): Promise<void> => {
  const failedAttempts = alert.attempts + 1;
  if (failedAttempts >= MAX_ATTEMPTS) {
    await markDone(alert);
    logger.error('Gave up sending an alert to the ELS', {
      'chat.id': alert.chatId,
      'els.outcome': response.outcome,
      'http.response.status_code': response.status,
      'els.attempts': failedAttempts,
    });
    return;
  }

  const delayMs = retryDelayMs(failedAttempts);
  // A wrong address is a mistake to fix, an ELS that is away a matter of time. Only the first
  // failure of a revision is worth a line; the attempts after it would write one a minute.
  if (alert.attempts === 0) {
    const fields = {
      'chat.id': alert.chatId,
      'els.outcome': response.outcome,
      'http.response.status_code': response.status,
    };
    if (response.outcome === 'misdirected') {
      logger.error('The ELS refused an alert, its address looks wrong; retrying', fields);
    } else {
      logger.warn('The ELS did not take an alert; retrying', fields);
    }
  } else {
    logger.debug('The ELS did not take an alert again', {
      'chat.id': alert.chatId,
      'els.outcome': response.outcome,
      'els.attempts': failedAttempts,
    });
  }

  // a revision raised meanwhile keeps its own schedule: its change made it due at once
  await prisma.$executeRaw`
    UPDATE "EmergencyWebhook"
    SET "attempts" = CASE WHEN "revision" = ${alert.revision} THEN ${failedAttempts} ELSE "attempts" END,
        "nextAttemptAt" = CASE WHEN "revision" = ${alert.revision} THEN timezone('UTC', now()) + make_interval(secs => ${delayMs / 1000}) ELSE "nextAttemptAt" END,
        "leaseUntil" = NULL,
        "updatedAt" = timezone('UTC', now())
    WHERE "chatId" = ${alert.chatId}`;
  if (delayMs < RETRY_EVERY_MS) kickAfter(delayMs);
};

/** The field names the ELS could not use, from its answer `{ id, ignoriert }`. */
export const ignoredFieldsOf = (body: unknown): string[] => {
  if (typeof body !== 'object' || body === null) return [];
  const ignored = (body as Record<string, unknown>)['ignoriert'];
  return Array.isArray(ignored)
    ? ignored.filter((field): field is string => typeof field === 'string')
    : [];
};

/** Sends one alert and writes back what came of it. */
const sendAlert = async (connection: ElsConnection, alert: ClaimedAlert): Promise<void> => {
  const payload = await readEmergencyPayload(alert.chatId);
  if (payload === undefined) {
    await markDone(alert);
    logger.warn('An alert queued for the ELS is no emergency chat, not sending it', {
      'chat.id': alert.chatId,
    });
    return;
  }

  const response = await postToEls(connection, 'notrufe', payload);
  switch (response.outcome) {
    case 'accepted': {
      await markDone(alert);
      // names of fields, never their values
      const ignored = ignoredFieldsOf(response.body);
      if (ignored.length > 0) {
        logger.warn('The ELS took an alert but could not use some of its fields', {
          'chat.id': alert.chatId,
          'els.ignored_fields': ignored.join(','),
        });
      }
      if (alert.attempts > 0) {
        logger.info('The ELS took an alert after failed attempts', {
          'chat.id': alert.chatId,
          'els.attempts': alert.attempts,
        });
      }
      return;
    }
    case 'invalid': {
      // a body the ELS cannot read gets no better by sending it again
      await markDone(alert);
      logger.error('The ELS refused an alert as invalid, not sending it again', {
        'chat.id': alert.chatId,
        'http.response.status_code': response.status,
      });
      return;
    }
    case 'unauthorized': {
      noteTokenRejected();
      await releaseLease(alert);
      return;
    }
    default: {
      await scheduleRetry(alert, response);
    }
  }
};

/** Sends one alert, and treats a failure of its own, like a lost database, as a failed attempt. */
const sendAlertSafely = async (connection: ElsConnection, alert: ClaimedAlert): Promise<void> => {
  try {
    await sendAlert(connection, alert);
  } catch (error) {
    logger.warn('Could not send an alert to the ELS', { error, 'chat.id': alert.chatId });
    await scheduleRetry(alert, { outcome: 'unreachable', status: undefined, body: undefined });
  }
};

/**
 * Sends due alerts until none are left. One loop per process: a call while it runs joins it and
 * has it look again, so an answer given during a send is not left waiting for the minute task.
 */
export function drainElsWebhook(): Promise<void> {
  const current = state();
  if (current.draining !== undefined) {
    current.kickedWhileDraining = true;
    return current.draining;
  }

  const drain = (async (): Promise<void> => {
    try {
      do {
        current.kickedWhileDraining = false;
        for (;;) {
          if (current.tokenRejected) return;
          const connection = await activeConnection();
          if (connection === undefined) return;
          const claimed = await claimDueAlerts();
          if (claimed.length === 0) break;
          await Promise.all(claimed.map((alert) => sendAlertSafely(connection, alert)));
        }
      } while (state().kickedWhileDraining);
    } finally {
      current.draining = undefined;
    }
  })();
  current.draining = drain;
  return drain;
}

/**
 * Calls `/api/v1/verbindung`, the sign of life without which the ELS cannot tell a quiet camp
 * from a lost connection. An ELS that does not know the endpoint yet answers 404, logged once.
 */
export const sendElsHeartbeat = async (): Promise<void> => {
  const current = state();
  if (current.tokenRejected) return;
  const connection = await activeConnection();
  if (connection === undefined) return;

  const response = await postToEls(connection, 'verbindung', {});
  const previous = current.heartbeat;
  switch (response.outcome) {
    case 'accepted': {
      current.heartbeat = 'answered';
      if (previous === 'failing') logger.info('The ELS answers the sign of life again');
      return;
    }
    case 'unauthorized': {
      noteTokenRejected();
      return;
    }
    case 'misdirected': {
      if (response.status === 404) {
        current.heartbeat = 'not_supported';
        if (previous !== 'not_supported') {
          logger.info('The ELS does not take the sign of life yet');
        }
        return;
      }
      break;
    }
    default: {
      break;
    }
  }
  current.heartbeat = 'failing';
  if (previous !== 'failing') {
    logger.warn('The ELS does not answer the sign of life', {
      'els.outcome': response.outcome,
      'http.response.status_code': response.status,
    });
  }
};

/** The work of the minute task: the sign of life, then whatever alerts are due. */
export const runElsWebhookMinute = async (): Promise<void> => {
  await sendElsHeartbeat();
  await drainElsWebhook();
};
