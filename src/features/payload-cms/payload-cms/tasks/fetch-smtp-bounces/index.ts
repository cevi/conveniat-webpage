import { environmentVariables } from '@/config/environment-variables';
import {
  cleanupCompletedScheduledJobs,
  cleanupStaleScheduledJobs,
  MAIL_QUEUE,
  recoverStaleJobs,
} from '@/features/payload-cms/payload-cms/tasks/cleanup-stale-jobs';
import {
  sentMessageIds,
  updateTrackingRecords,
} from '@/features/payload-cms/payload-cms/tasks/fetch-smtp-bounces/db';
import { isDmarcAggregateReport } from '@/features/payload-cms/payload-cms/tasks/fetch-smtp-bounces/dmarc-report';
import {
  determineDeliveryStatus,
  getOriginalEnvelopeId,
  getQuotedMessageIds,
  parsePop3Messages,
} from '@/features/payload-cms/payload-cms/tasks/fetch-smtp-bounces/email-parser';
import { selectMessagesToProcess } from '@/features/payload-cms/payload-cms/tasks/fetch-smtp-bounces/message-selection';
import {
  scheduleAt,
  skipSchedule,
  type ScheduleDecision,
} from '@/features/payload-cms/payload-cms/tasks/schedule-decision';
import { mailErrorForLog } from '@/features/payload-cms/payload-cms/utils/mail-error-for-log';
import { redis } from '@/lib/db/redis';
import { simpleParser } from 'mailparser';
import POP3Command from 'node-pop3';
import type { Payload, PayloadRequest, TaskConfig } from 'payload';
import { countRunnableOrActiveJobsForQueue } from 'payload';

const FETCH_SMTP_BOUNCES_CRON = '*/15 * * * *'; // Every 15 minutes

const REDIS_BACKOFF_FAILURES_KEY = 'fetchSmtpBounces:backoff:failures';
const REDIS_BACKOFF_NEXT_ATTEMPT_KEY = 'fetchSmtpBounces:backoff:nextAttempt';

const POP3_SOCKET_TIMEOUT_MS = 30_000; // 30 seconds socket timeout
const POP3_TASK_TIMEOUT_MS = 120_000; // 2 minutes hard task timeout
const MAX_MESSAGES_PER_RUN = 100; // Process at most 100 messages per run

/**
 * Notes that a message was read and carried nothing for this deployment, so later runs skip
 * it and reach the rest of the mailbox.
 *
 * @param payload - The Payload instance to write the marker with.
 * @param uid - The POP3 UID of the message.
 * @param trackingRecordId - The existing tracking record for this UID, when there is one.
 */
const recordIgnoredMessage = async (
  payload: Payload,
  uid: string,
  trackingRecordId?: string,
): Promise<void> => {
  const ignoredAt = new Date().toISOString();

  // eslint-disable-next-line unicorn/prefer-ternary
  if (trackingRecordId === undefined) {
    await payload.create({
      collection: 'smtp-bounce-mail-tracking',
      data: { uid, failureCount: 0, lastAttempt: ignoredAt, ignoredAt },
    });
  } else {
    await payload.update({
      collection: 'smtp-bounce-mail-tracking',
      id: trackingRecordId,
      data: { lastAttempt: ignoredAt, ignoredAt },
    });
  }
};

export const fetchSmtpBouncesTask: TaskConfig<'fetchSmtpBounces'> = {
  slug: 'fetchSmtpBounces',
  retries: 0,
  schedule: [
    {
      cron: FETCH_SMTP_BOUNCES_CRON,
      queue: MAIL_QUEUE,
      hooks: {
        beforeSchedule: async ({ queueable, req }): Promise<ScheduleDecision> => {
          // 1. Calculate the 15-minute slot lock to ensure only one instance schedules the job per slot in a cluster
          const periodMs = 15 * 60 * 1000;
          const currentSlot = Math.floor(Date.now() / periodMs) * periodMs;
          const lockKey = `fetchSmtpBounces:schedule-lock:${currentSlot}`;
          const lockTtlMs = 14 * 60 * 1000; // 14 minutes lock duration for the 15-minute slot

          let hasLock = false;
          try {
            const result = await redis.set(lockKey, '1', 'PX', lockTtlMs, 'NX');
            hasLock = result === 'OK';
          } catch (error) {
            req.payload.logger.error({
              err: error instanceof Error ? error : new Error(String(error)),
              msg: 'Failed to acquire Redis scheduling lock. Falling back to DB checks.',
            });
            hasLock = true;
          }

          if (!hasLock) {
            req.payload.logger.debug(
              `fetchSmtpBounces: slot ${currentSlot} already locked/scheduled for this 15m window. Skipping.`,
            );
            return skipSchedule();
          }

          await cleanupCompletedScheduledJobs(req, 'fetchSmtpBounces');
          await cleanupStaleScheduledJobs(req, 'fetchSmtpBounces', 15);
          await recoverStaleJobs(req, 15);

          // 2. Prevent parallel execution: check if there is an active or runnable fetchSmtpBounces job
          let runnableOrActiveJobs = 0;
          try {
            runnableOrActiveJobs = await countRunnableOrActiveJobsForQueue({
              queue: queueable.scheduleConfig.queue,
              req,
              taskSlug: 'fetchSmtpBounces',
              onlyScheduled: true,
            });
          } catch (error) {
            req.payload.logger.error({
              err: error instanceof Error ? error : new Error(String(error)),
              msg: 'Failed to count active fetchSmtpBounces jobs. Skipping schedule to be safe.',
            });
            return skipSchedule();
          }

          if (runnableOrActiveJobs > 0) {
            req.payload.logger.debug(
              { 'jobs.runnable_or_active': runnableOrActiveJobs },
              'fetchSmtpBounces: active or runnable jobs already exist. Skipping scheduling.',
            );
            return skipSchedule();
          }

          // 3. Only run POP3 check if we have outgoing emails sent in the last 7 days that are still missing dsnReceivedAt
          const sevenDaysAgo = new Date();
          sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

          let pendingDsnCount = 0;
          try {
            const pendingCountResult = await req.payload.count({
              collection: 'outgoing-emails',
              where: {
                and: [
                  { dsnReceivedAt: { exists: false } },
                  { createdAt: { greater_than_equal: sevenDaysAgo.toISOString() } },
                ],
              },
            });
            pendingDsnCount = pendingCountResult.totalDocs;
          } catch (error) {
            req.payload.logger.error({
              err: error instanceof Error ? error : new Error(String(error)),
              msg: 'Failed to query pending DSN email count. Skipping schedule.',
            });
            return skipSchedule();
          }

          if (pendingDsnCount === 0) {
            req.payload.logger.debug(
              'fetchSmtpBounces: No outgoing emails in the last 7 days are waiting for DSN. Skipping.',
            );
            return skipSchedule();
          }

          req.payload.logger.debug(
            { 'smtp.pending_dsn_count': pendingDsnCount },
            'fetchSmtpBounces: Slot lock acquired, pending DSN emails found. Scheduling job.',
          );

          return scheduleAt(queueable.waitUntil);
        },
      },
    },
  ],
  inputSchema: [],
  handler: async ({ req }: { req: PayloadRequest }): Promise<{ output: { status: string } }> => {
    let timeoutTimer: NodeJS.Timeout | undefined = undefined;

    const timeoutPromise = new Promise<{ output: { status: string } }>((_, reject) => {
      timeoutTimer = setTimeout(() => {
        reject(
          new Error(`fetchSmtpBounces execution timed out after ${POP3_TASK_TIMEOUT_MS / 1000}s`),
        );
      }, POP3_TASK_TIMEOUT_MS);
    });

    const executeTask = async (): Promise<{ output: { status: string } }> => {
      const { payload } = req;
      const { logger } = payload;

      let consecutiveConnectionFailures = 0;
      let nextAllowedAttemptTime = 0;

      try {
        const failuresValue = await redis.get(REDIS_BACKOFF_FAILURES_KEY);
        consecutiveConnectionFailures =
          failuresValue !== null && failuresValue !== '' ? Number.parseInt(failuresValue, 10) : 0;

        const nextAttemptValue = await redis.get(REDIS_BACKOFF_NEXT_ATTEMPT_KEY);
        nextAllowedAttemptTime =
          nextAttemptValue !== null && nextAttemptValue !== ''
            ? Number.parseInt(nextAttemptValue, 10)
            : 0;
      } catch (error) {
        logger.error({
          err: error instanceof Error ? error : new Error(String(error)),
          msg: 'Failed to read POP3 backoff state from Redis. Continuing without backoff.',
        });
      }

      if (Date.now() < nextAllowedAttemptTime) {
        logger.debug(
          { 'smtp.next_attempt_at': new Date(nextAllowedAttemptTime).toISOString() },
          'fetchSmtpBounces task is backed off.',
        );
        return { output: { status: 'backed-off' } };
      }

      const host =
        typeof environmentVariables.SMTP_HOST === 'string'
          ? environmentVariables.SMTP_HOST
          : undefined;
      const user =
        typeof environmentVariables.SMTP_USER === 'string'
          ? environmentVariables.SMTP_USER
          : undefined;
      const password =
        typeof environmentVariables.SMTP_PASS === 'string'
          ? environmentVariables.SMTP_PASS
          : undefined;

      if (
        host === undefined ||
        host.length === 0 ||
        user === undefined ||
        user.length === 0 ||
        password === undefined ||
        password.length === 0
      ) {
        logger.debug('Skipping fetchSmtpBounces: Missing POP3/SMTP credentials.');
        return { output: { status: 'skipped' } };
      }

      const pop3 = new POP3Command({
        host,
        port: 995,
        tls: true,
        user,
        password,
        timeout: POP3_SOCKET_TIMEOUT_MS,
      });

      try {
        const listResponseRaw = await pop3.UIDL();
        // Reset backoff on successful connection
        consecutiveConnectionFailures = 0;
        nextAllowedAttemptTime = 0;

        try {
          await redis.set(REDIS_BACKOFF_FAILURES_KEY, '0');
          await redis.set(REDIS_BACKOFF_NEXT_ATTEMPT_KEY, '0');
        } catch (error) {
          logger.error({
            err: error instanceof Error ? error : new Error(String(error)),
            msg: 'Failed to reset backoff state in Redis',
          });
        }

        const messages = parsePop3Messages(listResponseRaw);

        if (messages.length === 0) {
          logger.debug('No messages found in inbox while checking for bounces.');
          return { output: { status: 'empty' } };
        }

        // One read of the per-message state for the whole run. The mailbox holds thousands of
        // messages, so a query per message was both a round trip per message and no help in
        // deciding which messages to read in the first place.
        const trackingDocuments = await payload.find({
          collection: 'smtp-bounce-mail-tracking',
          pagination: false,
        });

        const trackingByUid = new Map(
          trackingDocuments.docs.map((document_) => [document_.uid, document_]),
        );

        // Drop state for messages that have since left the mailbox, so the collection stays
        // the size of the mailbox instead of growing with everything ever seen.
        const mailboxUids = new Set(messages.map(({ uid }) => uid));
        const departedUids = [...trackingByUid.keys()].filter((uid) => !mailboxUids.has(uid));
        if (departedUids.length > 0) {
          await payload.delete({
            collection: 'smtp-bounce-mail-tracking',
            where: { uid: { in: departedUids } },
          });
          for (const uid of departedUids) trackingByUid.delete(uid);
        }

        const ignoredUids = new Set(
          [...trackingByUid.values()]
            .filter(
              (document_) => document_.ignoredAt !== null && document_.ignoredAt !== undefined,
            )
            .map((document_) => document_.uid),
        );

        const messagesToProcess = selectMessagesToProcess(
          messages,
          ignoredUids,
          MAX_MESSAGES_PER_RUN,
        );

        logger.debug(
          {
            'smtp.message_count': messages.length,
            'smtp.ignored_count': ignoredUids.size,
            'smtp.processing_count': messagesToProcess.length,
          },
          'Checking the inbox for bounces.',
        );

        let ignoredCount = 0;
        let matchedCount = 0;
        let dmarcCount = 0;
        let poisonPillCount = 0;
        let errorCount = 0;

        // Memoize the recent outgoing emails in a map to prevent gigabytes of memory allocation
        // and nested O(N*M) lookups when processing hundreds of bounce emails in a single fetch job
        let cachedOutgoingIdMap: Map<string, string> | undefined = undefined;

        for (const { id: messageId, uid } of messagesToProcess) {
          // Sleep 500ms to maintain max 2 requests per second POP3 rate limit
          await new Promise((resolve) => setTimeout(resolve, 500));
          // Check for previous failures
          const trackingRecord = trackingByUid.get(uid);
          const failureCount = trackingRecord?.failureCount ?? 0;

          if (failureCount >= 3) {
            logger.error({
              msg: `Message ${uid} (ID ${messageId}) failed ${failureCount} times. Poison pill detected. Deleting from inbox.`,
            });
            await pop3.DELE(messageId);
            await payload.delete({
              collection: 'smtp-bounce-mail-tracking',
              where: { uid: { equals: uid } },
            });
            poisonPillCount++;
            continue;
          }

          let carriedNothing = false;

          try {
            const rawEmailString = await pop3.RETR(messageId);
            // node-pop3 hands back a stream only when `parseStreamToString` is off.
            if (typeof rawEmailString !== 'string') {
              throw new TypeError(`RETR of message ${uid} returned a stream`);
            }
            const parsedEmail = await simpleParser(rawEmailString);

            if (isDmarcAggregateReport(parsedEmail)) {
              // The `rua=` for cevi.tools points at this mailbox, so most of it is these. They
              // report on a domain rather than on a message, so no deployment will ever match
              // one, and marking them read only stops us re-reading a mailbox that keeps
              // growing. Nothing here consumes them, so drop them.
              await pop3.DELE(messageId);
              if (trackingRecord?.id !== undefined) {
                await payload.delete({
                  collection: 'smtp-bounce-mail-tracking',
                  id: trackingRecord.id,
                });
              }
              dmarcCount++;
              continue;
            }

            const { isSuccess, dsnString, recipientBounces } = determineDeliveryStatus(parsedEmail);
            const envId = getOriginalEnvelopeId(parsedEmail);

            let matched = false;

            // One stored result per notification, however many recipients it covers. It is a
            // failure as soon as one of them failed.
            const processTrackingUpdate = async (idToMatch: string): Promise<boolean> =>
              updateTrackingRecords(
                payload,
                idToMatch,
                recipientBounces.length > 0
                  ? recipientBounces.every((bounce) => bounce.isSuccess)
                  : isSuccess,
                dsnString,
                rawEmailString,
                recipientBounces,
              );

            // Process if a valid envId was extracted
            if (typeof envId === 'string' && envId.length > 0) {
              matched = await processTrackingUpdate(envId);
            }

            // A server that does not pass the envelope id on still returns the headers of the
            // mail, so the Message-ID finds it. Only the Message-ID: it is the one thing in a
            // notification that somebody who never got the mail cannot make up.
            if (!matched) {
              const quotedMessageIds = getQuotedMessageIds(parsedEmail, rawEmailString);

              if (quotedMessageIds.length > 0) {
                if (cachedOutgoingIdMap === undefined) {
                  // Scan recent outgoing emails (up to 1000, within the last 30 days)
                  const thirtyDaysAgo = new Date();
                  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

                  const recentOutgoing = await payload.find({
                    collection: 'outgoing-emails',
                    where: {
                      createdAt: {
                        greater_than_equal: thirtyDaysAgo.toISOString(),
                      },
                    },
                    limit: 1000,
                    sort: '-createdAt',
                    select: {
                      smtpResults: true,
                    },
                  });

                  cachedOutgoingIdMap = new Map<string, string>();
                  for (const document_ of recentOutgoing.docs) {
                    for (const sentMessageId of sentMessageIds(document_.smtpResults)) {
                      cachedOutgoingIdMap.set(sentMessageId, String(document_.id));
                    }
                  }
                }

                for (const quotedMessageId of quotedMessageIds) {
                  const matchedDocumentId = cachedOutgoingIdMap.get(quotedMessageId);
                  if (matchedDocumentId !== undefined) {
                    matched = await processTrackingUpdate(matchedDocumentId);

                    if (matched) {
                      logger.debug(
                        { 'outgoing_email.id': matchedDocumentId },
                        'Processed bounce for outgoing email by its Message-ID',
                      );
                      break;
                    }
                  }
                }
              }
            }
            if (matched) {
              // Only delete if successfully processed and matches an ID in our database
              await pop3.DELE(messageId);

              // Clear failure tracking if successful
              if (trackingRecord?.id !== undefined) {
                await payload.delete({
                  collection: 'smtp-bounce-mail-tracking',
                  id: trackingRecord.id,
                });
              }
              matchedCount++;
            } else {
              carriedNothing = true;
              ignoredCount++;
            }
          } catch (error: unknown) {
            // We isolate individual message failures so the loop continues
            // We DO NOT delete the message here so it can be retried on the next run
            logger.error({
              'pop3.message_number': messageId,
              'pop3.uid': uid,
              err: mailErrorForLog(error),
              msg: 'Failed to process message, leaving in inbox for retry',
            });
            errorCount++;

            // Increment failure count
            const data = {
              failureCount: failureCount + 1,
              lastAttempt: new Date().toISOString(),
            };

            // eslint-disable-next-line unicorn/prefer-ternary
            if (trackingRecord?.id === undefined) {
              await payload.create({
                collection: 'smtp-bounce-mail-tracking',
                data: {
                  ...data,
                  uid,
                },
              });
            } else {
              await payload.update({
                collection: 'smtp-bounce-mail-tracking',
                id: trackingRecord.id,
                data,
              });
            }
          }

          // Outside the per-message catch on purpose: failing to write our own bookkeeping is
          // not a fault of the message, and counting it as one would walk the message towards
          // the poison-pill threshold and delete mail that belongs to another deployment.
          if (carriedNothing) {
            // Nothing in this message points at a record of ours, and nothing later will: the
            // outgoing-emails row exists before the mail leaves, so a notification we cannot
            // place belongs to another deployment or predates the collection. Leave it in the
            // shared mailbox for whoever it belongs to, but stop reading it.
            await recordIgnoredMessage(payload, uid, trackingRecord?.id);
          }
        }

        // One summary line per run, at info only when the run changed something, because the
        // check runs every 15 minutes and mostly finds nothing of ours.
        const changedSomething = matchedCount + dmarcCount + poisonPillCount + errorCount > 0;
        logger[changedSomething ? 'info' : 'debug'](
          {
            'smtp.messages_read': messagesToProcess.length,
            'smtp.message_count': messages.length,
            'smtp.matched_count': matchedCount,
            'smtp.dmarc_deleted_count': dmarcCount,
            'smtp.newly_ignored_count': ignoredCount,
            'smtp.poison_pill_count': poisonPillCount,
            'smtp.error_count': errorCount,
          },
          'Bounce check complete',
        );
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        const isConnectionError =
          errorMessage.includes('ETIMEDOUT') ||
          errorMessage.includes('ECONNREFUSED') ||
          errorMessage.includes('EHOSTUNREACH') ||
          errorMessage.includes('ENOTFOUND');

        if (isConnectionError) {
          consecutiveConnectionFailures++;
          // Exponential backoff: 5m, 10m, 20m, 40m... max 4 hours
          const backoffMinutes = Math.min(5 * 2 ** (consecutiveConnectionFailures - 1), 240);
          nextAllowedAttemptTime = Date.now() + backoffMinutes * 60 * 1000;

          try {
            await redis.set(REDIS_BACKOFF_FAILURES_KEY, String(consecutiveConnectionFailures));
            await redis.set(REDIS_BACKOFF_NEXT_ATTEMPT_KEY, String(nextAllowedAttemptTime));
          } catch (redisError) {
            logger.error({
              err: redisError instanceof Error ? redisError : new Error(String(redisError)),
              msg: 'Failed to save POP3 backoff state in Redis',
            });
          }

          logger.error({
            err: error instanceof Error ? error : new Error(String(error)),
            msg: `POP3 connection error in fetchSmtpBounces. Backing off for ${backoffMinutes} minutes.`,
          });
        } else {
          logger.error({
            err: error instanceof Error ? error : new Error(String(error)),
            msg: 'POP3 fetch error in fetchSmtpBounces',
          });
        }
        return { output: { status: 'error' } };
      } finally {
        // Guaranteed resource cleanup, even if exceptions are thrown early
        await Promise.race([
          pop3.QUIT(),
          new Promise((resolve) => setTimeout(resolve, 3000)),
        ]).catch((error: unknown) =>
          logger.error({
            err: error instanceof Error ? error : new Error(String(error)),
            msg: 'Failed to close POP3 connection safely',
          }),
        );
      }

      return { output: { status: 'processed' } };
    };

    try {
      return await Promise.race([executeTask(), timeoutPromise]);
    } finally {
      clearTimeout(timeoutTimer);
    }
  },
};
