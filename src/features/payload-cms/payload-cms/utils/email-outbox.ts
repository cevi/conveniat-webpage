import { mailErrorForLog } from '@/features/payload-cms/payload-cms/utils/mail-error-for-log';
import {
  sendTrackedEmail,
  type SendEmailOptions,
  type TrackedEmailResult,
} from '@/features/payload-cms/payload-cms/utils/send-tracked-email';
import type { OutgoingEmail } from '@/features/payload-cms/payload-types';
import { reserveBackgroundEmail } from '@/lib/background-email-budget';
import { trackBackgroundWork } from '@/lib/background-work';
import { redis } from '@/lib/db/redis';
import { MAIL_ATTACHMENT_BUCKET_NAME, s3Client } from '@/lib/s3';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { randomUUID } from 'node:crypto';
import type { Payload, Where } from 'payload';

/**
 * A mail nobody is waiting at a screen for: a bill, a reminder, a report.
 *
 * Narrower than what the transport accepts on purpose. Only what is listed here is stored
 * with the queued mail, so anything else a caller passed would be dropped without a trace
 * by the time the mail is sent.
 */
export interface BackgroundEmail {
  to: string | string[];
  subject: string;
  text?: string;
  html?: string;
  attachments?: { filename: string; content: Buffer; contentType?: string }[];
  /** the Besuchstag bill the mail carries, whose mail status follows the mail's delivery */
  visitDayBill?: string;
}

/**
 * The envelope a form mail was written with, kept with it while it waits in the queue:
 * a contact form answers to whoever filled it in, and an approval mail may name a sender.
 */
// A type rather than an interface, so it fits the `json` column it is stored in.
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
type QueuedHeaders = {
  from?: unknown;
  cc?: unknown;
  bcc?: unknown;
  replyTo?: unknown;
};

const HEADER_NAMES = ['from', 'cc', 'bcc', 'replyTo'] as const;

/** The envelope a mail was written with. The column is `json`, so it may hold anything. */
export const readQueuedHeaders = (value: unknown): QueuedHeaders => {
  if (typeof value !== 'object' || value === null) return {};
  const stored = value as Record<string, unknown>;
  return Object.fromEntries(
    HEADER_NAMES.filter((name) => stored[name] !== undefined && stored[name] !== null).map(
      (name) => [name, stored[name]],
    ),
  );
};

/** Where one attachment of a queued mail waits. */
interface StoredAttachment {
  filename: string;
  key: string;
  contentType?: string;
}

export interface OutboxDrainSummary {
  sent: number;
  failed: number;
  discarded: number;
  /** Set when the hourly budget ran out with mails still waiting. */
  budgetExhausted: boolean;
  /** Set when the other replica was already draining. */
  duplicate?: boolean;
  /** How many mails the server put off; they are queued again. */
  postponed?: number;
  /** Set when the mail server took no mail, for its limit or an outage; the queue now holds. */
  serverUnavailable?: boolean;
  /** Set when the queue was holding after such a failure and sent nothing. */
  held?: boolean;
  /** How many form mails whose send was cut off went back into the queue. */
  requeued?: number;
}

export interface OutboxDrainHooks {
  /**
   * Asked right before a mail goes out, which can be days after it was queued. Answers
   * with the reason when the mail is no longer wanted; the mail is then discarded.
   */
  staleReason?: (email: OutgoingEmail) => Promise<string | undefined>;
}

const DRAIN_LOCK_KEY = 'email:outbox-drain-lock';
/** A full hour's budget at a few seconds a mail still fits; a drain that died frees the queue after this. */
const DRAIN_LOCK_TTL_MS = 10 * 60 * 1000;
/**
 * Set when the mail server took no mail, because it could not be reached or because its limit
 * of outgoing mail was reached. Its limit counts every mail of the domain, the forms' confirmations and other deployments
 * included, so our own budget can have room while the server has none.
 */
const HOLD_KEY = 'email:outbox-hold';
/**
 * How long the queue waits after such a failure before it tries one mail again, and how long a
 * single mail the server put off waits. The server counts its limit over the last sixty
 * minutes, so room comes back bit by bit as the oldest mails age out.
 */
const HOLD_MS = 10 * 60 * 1000;
const RELEASE_SCRIPT = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
end
return 0
`;

/** The column is `json`, so it holds whatever was written, including nothing. */
const readStoredAttachments = (value: unknown): StoredAttachment[] => {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (entry): entry is StoredAttachment =>
      typeof entry === 'object' &&
      entry !== null &&
      typeof (entry as StoredAttachment).filename === 'string' &&
      typeof (entry as StoredAttachment).key === 'string',
  );
};

const deleteStoredAttachments = async (
  payload: Payload,
  attachments: StoredAttachment[],
): Promise<void> => {
  for (const attachment of attachments) {
    try {
      await s3Client.send(
        new DeleteObjectCommand({ Bucket: MAIL_ATTACHMENT_BUCKET_NAME, Key: attachment.key }),
      );
    } catch (error) {
      // The mail is dealt with either way; a copy left behind is a cleanup problem.
      payload.logger.warn({
        err: error,
        msg: `Could not delete queued mail attachment ${attachment.key}.`,
      });
    }
  }
};

/**
 * Deletes the stored attachments of a mail that has been sent or given up on.
 *
 * They are copies made for the wait in the queue, so nothing is lost with them.
 */
export const releaseQueuedAttachments = async (
  payload: Payload,
  email: Pick<OutgoingEmail, 'id' | 'queuedAttachments'>,
): Promise<void> => {
  const stored = readStoredAttachments(email.queuedAttachments);
  if (stored.length === 0) return;
  await deleteStoredAttachments(payload, stored);
  await payload.update({
    collection: 'outgoing-emails',
    id: email.id,
    data: { queuedAttachments: [] },
  });
};

/**
 * Deletes the set-aside attachments of a mail once its row says it was sent.
 *
 * The send reports success as soon as the server took the mail, even when the result could
 * not be written onto the row. Such a row is still `pending`: a person may resend it, and a
 * form mail goes back into the queue, and both need the attachments.
 *
 * Never throws: the mail has left, and a caller must not take a failed cleanup for a failed send.
 */
const releaseAttachmentsOfSentEmail = async (payload: Payload, id: string): Promise<void> => {
  try {
    const row = await payload.findByID({ collection: 'outgoing-emails', id, depth: 0 });
    if (row.deliveryStatus === 'success') await releaseQueuedAttachments(payload, row);
  } catch (error) {
    payload.logger.warn({
      'outgoing_email.id': id,
      err: mailErrorForLog(error),
      msg: 'Could not release the stored attachments of a sent mail.',
    });
  }
};

/** Copies attachments to the bucket where a queued mail's attachments wait. */
const storeAttachments = async (
  payload: Payload,
  attachments: NonNullable<BackgroundEmail['attachments']>,
): Promise<StoredAttachment[]> => {
  const folder = randomUUID();
  const stored: StoredAttachment[] = [];
  try {
    for (const [index, attachment] of attachments.entries()) {
      // Two uploads may share a name; the index keeps one from overwriting the other.
      const key = `${folder}/${String(index)}/${attachment.filename}`;
      await s3Client.send(
        new PutObjectCommand({
          Bucket: MAIL_ATTACHMENT_BUCKET_NAME,
          Key: key,
          Body: attachment.content,
          ...(attachment.contentType === undefined ? {} : { ContentType: attachment.contentType }),
        }),
      );
      stored.push({
        filename: attachment.filename,
        key,
        ...(attachment.contentType === undefined ? {} : { contentType: attachment.contentType }),
      });
    }
    return stored;
  } catch (error) {
    await deleteStoredAttachments(payload, stored);
    throw error;
  }
};

/**
 * Puts a mail into the outgoing queue instead of sending it.
 *
 * The mail becomes an `outgoing-emails` row in `queued`, and `drainEmailOutbox` sends it
 * as soon as the hourly budget for background mail has room. Attachments are copied to
 * the attachment bucket, because the mail may leave days later and has to carry what it
 * carried when it was written.
 *
 * `success` on the result means the mail is queued, not that it has left.
 *
 * @param billParticipantId one participation for a bill, several for a reminder to a Hof
 */
export const queueBackgroundEmail = async (
  payload: Payload,
  email: BackgroundEmail,
  billParticipantId?: string | string[],
): Promise<TrackedEmailResult> => {
  const stored = await storeAttachments(payload, email.attachments ?? []);

  try {
    const document_ = await payload.create({
      collection: 'outgoing-emails',
      data: {
        to: Array.isArray(email.to) ? email.to.join(', ') : email.to,
        subject: email.subject,
        ...(email.html === undefined ? {} : { html: email.html }),
        ...(email.text === undefined ? {} : { text: email.text }),
        deliveryStatus: 'queued',
        queuedAttachments: stored,
        ...(typeof billParticipantId === 'string' ? { billParticipant: billParticipantId } : {}),
        ...(Array.isArray(billParticipantId) ? { billParticipants: billParticipantId } : {}),
        ...(email.visitDayBill === undefined ? {} : { visitDayBill: email.visitDayBill }),
      },
    });

    return { success: true, outgoingEmailId: document_.id };
  } catch (error) {
    await deleteStoredAttachments(payload, stored);
    throw error;
  }
};

/**
 * Takes a mail out of the queue without sending it, and records why on the row.
 *
 * Does nothing to a mail that is no longer queued, so it is safe to call on any row.
 */
export const discardQueuedEmail = async (
  payload: Payload,
  email: Pick<OutgoingEmail, 'id' | 'to' | 'deliveryStatus' | 'queuedAttachments'> & {
    rawSmtpResults?: unknown;
  },
  reason: string,
): Promise<void> => {
  if (email.deliveryStatus !== 'queued') return;

  const results = [
    ...(Array.isArray(email.rawSmtpResults) ? (email.rawSmtpResults as unknown[]) : []),
    { success: false, to: email.to, error: `Not sent: ${reason}` },
  ];
  await payload.update({
    collection: 'outgoing-emails',
    id: email.id,
    // Not a failed delivery, so a bill waiting for this mail is not parked for review.
    context: { mailDiscarded: true },
    data: {
      deliveryStatus: 'error',
      smtpResults: results,
      rawSmtpResults: results,
      queuedAttachments: [],
    },
  });
  await deleteStoredAttachments(payload, readStoredAttachments(email.queuedAttachments));
};

/**
 * Discards every queued mail to one participation.
 *
 * For whoever is about to send that participation a newer mail: the queued one would
 * otherwise follow it hours later, with the attachment it was queued with.
 */
export const discardQueuedEmailsFor = async (
  payload: Payload,
  billParticipantId: string,
  reason: string,
): Promise<void> => {
  const queued = await payload.find({
    collection: 'outgoing-emails',
    where: {
      and: [
        { deliveryStatus: { equals: 'queued' } },
        { billParticipant: { equals: billParticipantId } },
      ],
    },
    limit: 100,
  });
  for (const email of queued.docs) await discardQueuedEmail(payload, email, reason);
};

/** Fetches the attachments a queued mail was written with. */
export const loadQueuedAttachments = async (
  email: Pick<OutgoingEmail, 'queuedAttachments'>,
): Promise<NonNullable<BackgroundEmail['attachments']>> => {
  const attachments: NonNullable<BackgroundEmail['attachments']> = [];
  for (const attachment of readStoredAttachments(email.queuedAttachments)) {
    const response = await s3Client.send(
      new GetObjectCommand({ Bucket: MAIL_ATTACHMENT_BUCKET_NAME, Key: attachment.key }),
    );
    if (!response.Body) throw new Error(`Queued attachment ${attachment.key} is empty.`);
    attachments.push({
      filename: attachment.filename,
      content: Buffer.from(await response.Body.transformToByteArray()),
      ...(attachment.contentType === undefined ? {} : { contentType: attachment.contentType }),
    });
  }
  return attachments;
};

/** Until when the queue holds after the server took no mail; undefined when it does not. */
export const outboxHoldEndsAt = async (): Promise<Date | undefined> => {
  const remaining = await redis.pttl(HOLD_KEY);
  return remaining > 0 ? new Date(Date.now() + remaining) : undefined;
};

/** The submission a queued form mail belongs to, so its results are recorded there too. */
const formSubmissionIdOf = (email: OutgoingEmail): string | undefined => {
  const submission = email.formSubmission;
  if (submission === null || submission === undefined) return undefined;
  return typeof submission === 'string' ? submission : submission.id;
};

/** Stops the queue for a while after the server took no mail. */
export const holdQueue = async (payload: Payload, emailId: string): Promise<void> => {
  await redis.set(HOLD_KEY, '1', 'PX', HOLD_MS);
  payload.logger.warn({
    'outgoing_email.id': emailId,
    msg: 'Mail server takes no mail, for its limit or an outage; the outgoing queue holds.',
  });
};

/** The attachments of a mail as the transport takes them, where they are files in memory. */
const attachmentsOf = (email: SendEmailOptions): NonNullable<BackgroundEmail['attachments']> => {
  const { attachments } = email as { attachments?: unknown };
  if (!Array.isArray(attachments)) return [];
  return attachments.filter(
    (attachment): attachment is { filename: string; content: Buffer; contentType?: string } =>
      typeof attachment === 'object' &&
      attachment !== null &&
      typeof (attachment as { filename?: unknown }).filename === 'string' &&
      Buffer.isBuffer((attachment as { content?: unknown }).content),
  );
};

/** The recipients of a mail as the row stores them. */
const recipientsOf = (to: unknown): string => {
  if (Array.isArray(to)) return to.map(String).join(', ');
  return typeof to === 'string' ? to : 'unknown';
};

/**
 * Moves one mail to another status if it still meets the conditions, and says whether it did.
 *
 * One atomic write in the database. `payload.update` with a `where` reads the matching rows
 * first and then writes each by its id, so two callers could both get the same mail. This one
 * runs no hooks; the collection's only act on `success` and `error`.
 */
const moveIfStill = async (
  payload: Payload,
  id: string,
  conditions: Where[],
  deliveryStatus: 'queued' | 'pending',
): Promise<boolean> => {
  // typed as always a document, but null when no row matched
  const moved: unknown = await payload.db.updateOne({
    collection: 'outgoing-emails',
    where: { and: [{ id: { equals: id } }, ...conditions] },
    data: { deliveryStatus },
  });
  return moved !== null;
};

/**
 * Takes a mail out of the queue to send it, and says whether it was still there: the queue, the
 * form that wrote the mail and a person resending it may reach for it at the same moment, and
 * only one may send it.
 */
export const claimQueuedEmail = async (payload: Payload, id: string): Promise<boolean> =>
  moveIfStill(payload, id, [{ deliveryStatus: { equals: 'queued' } }], 'pending');

/**
 * Takes a mail to send it again by hand, and says whether that may happen: not while the queue,
 * its form or another person is sending it. One that stays `pending` was cut off, and only a
 * person who sets its status by hand can tell that it did not arrive.
 */
export const claimEmailForResend = async (payload: Payload, id: string): Promise<boolean> =>
  moveIfStill(payload, id, [{ deliveryStatus: { not_equals: 'pending' } }], 'pending');

/**
 * Writes the `outgoing-emails` row of a form mail before it is sent, as `queued`.
 *
 * The form answers before its mails have left, so the row carries everything the mail needs
 * to be sent from the queue: its attachments, set aside in the attachment bucket, and its
 * envelope. A mail whose send never starts leaves from the queue within a minute, and one cut
 * off in the middle goes back into it, see `requeueAbandonedFormEmails`.
 *
 * Written outside any request transaction: the send that follows runs outside it too, and
 * must find the row to claim it.
 *
 * @returns the id of the row
 */
export const createFormEmailRecord = async (
  payload: Payload,
  email: SendEmailOptions,
  formSubmissionId: string,
): Promise<string> => {
  const { to, subject, html } = email as { to?: unknown; subject?: unknown; html?: unknown };
  const stored = await storeAttachments(payload, attachmentsOf(email));
  try {
    const document_ = await payload.create({
      collection: 'outgoing-emails',
      data: {
        to: recipientsOf(to),
        subject: typeof subject === 'string' ? subject : 'No Subject',
        ...(typeof html === 'string' ? { html } : {}),
        formSubmission: formSubmissionId,
        deliveryStatus: 'queued',
        queuedAttachments: stored,
        queuedHeaders: readQueuedHeaders(email),
      },
    });
    return document_.id;
  } catch (error) {
    await deleteStoredAttachments(payload, stored);
    throw error;
  }
};

/**
 * Sends a mail of a form, a confirmation, a contact form or an approval mail, right away.
 *
 * Somebody just submitted the form and waits for it, so it does not wait for its turn in the
 * queue. Only when the server cannot take it right now does it stay there, with its
 * attachments and envelope, and then ahead of every other queued mail.
 *
 * @param outgoingEmailId the row from `createFormEmailRecord`, which already carries what
 *   the queue needs; without one, a row is written here and gets it only on a refusal
 */
export const sendFormEmail = async (
  payload: Payload,
  email: SendEmailOptions,
  formSubmissionId: string,
  outgoingEmailId?: string,
): Promise<TrackedEmailResult> => {
  // `success` here means the queue is sending the mail already.
  if (outgoingEmailId !== undefined && !(await claimQueuedEmail(payload, outgoingEmailId))) {
    return { success: true, outgoingEmailId };
  }

  const result = await sendTrackedEmail(
    payload,
    email,
    formSubmissionId,
    undefined,
    outgoingEmailId,
    outgoingEmailId === undefined
      ? async (): Promise<Record<string, unknown>> => ({
          queuedAttachments: await storeAttachments(payload, attachmentsOf(email)),
          queuedHeaders: readQueuedHeaders(email),
        })
      : true,
  );
  if (result.serverUnavailable === true) await holdQueue(payload, result.outgoingEmailId);
  // Kept after a failed send, so that "resend" on the row still carries them.
  if (result.success && outgoingEmailId !== undefined && attachmentsOf(email).length > 0) {
    await releaseAttachmentsOfSentEmail(payload, outgoingEmailId);
  }
  return result;
};

/**
 * Stores the mails of a form and sends them once the caller has gone on.
 *
 * Resolves as soon as every mail has its row, so the form can answer without waiting for the
 * mail server. The mails then leave one after the other, because each adds its result to the
 * same submission. Never throws: the form has been submitted, whatever becomes of its mails.
 */
export const deliverFormEmails = async (
  payload: Payload,
  emails: SendEmailOptions[],
  formSubmissionId: string,
): Promise<void> => {
  const stored: { email: SendEmailOptions; outgoingEmailId: string | undefined }[] = [];
  for (const email of emails) {
    let outgoingEmailId: string | undefined;
    try {
      outgoingEmailId = await createFormEmailRecord(payload, email, formSubmissionId);
    } catch (error) {
      // Sent all the same: the send writes a row of its own.
      payload.logger.error({
        'form_submission.id': formSubmissionId,
        err: mailErrorForLog(error),
        msg: 'Could not store a form mail before sending it.',
      });
    }
    stored.push({ email, outgoingEmailId });
  }

  const send = async (): Promise<void> => {
    for (const { email, outgoingEmailId } of stored) {
      try {
        await sendFormEmail(payload, email, formSubmissionId, outgoingEmailId);
      } catch (error) {
        payload.logger.error({
          'outgoing_email.id': outgoingEmailId,
          'form_submission.id': formSubmissionId,
          err: mailErrorForLog(error),
          msg: 'Could not send a form mail.',
        });
      }
    }
  };
  trackBackgroundWork(send());
};

/**
 * Sends a mail a person asked for by hand in the admin panel, right away.
 *
 * When the server cannot take it right now, it goes into the queue, ahead of everything that
 * was scheduled. The result then says `queued`.
 */
export const sendEmailByHand = async (
  payload: Payload,
  email: SendEmailOptions,
  {
    billParticipantId,
    beforeQueued,
  }: {
    /** one participation for a bill, several for a reminder to a Hof */
    billParticipantId?: string | string[];
    /** Runs before the mail can leave the queue. When it throws, the mail fails instead. */
    beforeQueued?: () => Promise<void>;
  },
): Promise<TrackedEmailResult> => {
  const result = await sendTrackedEmail(
    payload,
    email,
    undefined,
    billParticipantId,
    undefined,
    async () => {
      const queuedAttachments = await storeAttachments(payload, attachmentsOf(email));
      try {
        await beforeQueued?.();
      } catch (error) {
        await deleteStoredAttachments(payload, queuedAttachments);
        throw error;
      }
      return { queuedAttachments, queuedHeaders: readQueuedHeaders(email), queuedByHand: true };
    },
  );
  if (result.serverUnavailable === true) await holdQueue(payload, result.outgoingEmailId);
  return result;
};

/**
 * A send takes at most a few minutes: the transport gives up on a silent socket after ten.
 * A form mail still `pending` after this was cut off, by a restart or a crash.
 */
const ABANDONED_AFTER_MS = 30 * 60 * 1000;
/** A confirmation a day late still helps; one from last week only confuses. */
const ABANDONED_UNTIL_MS = 24 * 60 * 60 * 1000;

/** Whether a form mail is on its way, or will be taken back into the queue as cut off. */
export const isFormEmailUnderway = (
  email: Pick<OutgoingEmail, 'deliveryStatus' | 'updatedAt'>,
): boolean =>
  email.deliveryStatus === 'pending' &&
  Date.parse(email.updatedAt) > Date.now() - ABANDONED_UNTIL_MS;

/**
 * Puts form mails whose send was cut off back into the queue.
 *
 * A form mail is sent after the form has answered, so a replica that stops at that moment
 * leaves its row `pending`. Unlike a bill, a form mail is better sent twice than never:
 * the rare one that did leave before the replica stopped arrives again. Only rows written
 * with their envelope are taken, which `createFormEmailRecord` and a refusal for the
 * server's limit both store; anything older stays for a person to resend.
 */
const requeueAbandonedFormEmails = async (payload: Payload): Promise<number> => {
  const now = Date.now();
  const abandoned: Where[] = [
    { deliveryStatus: { equals: 'pending' } },
    { formSubmission: { exists: true } },
    { queuedHeaders: { exists: true } },
    { updatedAt: { less_than: new Date(now - ABANDONED_AFTER_MS).toISOString() } },
    { updatedAt: { greater_than: new Date(now - ABANDONED_UNTIL_MS).toISOString() } },
  ];
  const { docs } = await payload.find({
    collection: 'outgoing-emails',
    where: { and: abandoned },
    pagination: false,
    depth: 0,
  });
  let requeued = 0;
  for (const email of docs) {
    // Asked again with the write: its send may have recorded a result since the read.
    if (!(await moveIfStill(payload, email.id, abandoned, 'queued'))) continue;
    requeued++;
    payload.logger.warn({
      'outgoing_email.id': email.id,
      'form_submission.id': formSubmissionIdOf(email),
      msg: 'Form mail was left pending by a send that never finished; it is queued again.',
    });
  }
  return requeued;
};

type QueueClause = Record<string, { exists: boolean } | { equals: true } | { not_equals: true }>;

/**
 * The order the queue sends in, first to last. Mails of a form come first: somebody submitted
 * it and waits for the answer. Then what a person sent by hand, and after it what was
 * scheduled. Bills come last. They are the one kind of mail that arrives by
 * the thousand, and a weekly report or a reminder queued behind them would otherwise wait for
 * days. Within one kind, the oldest goes first.
 */
const QUEUE_ORDER: QueueClause[][] = [
  [{ formSubmission: { exists: true } }],
  [{ formSubmission: { exists: false } }, { queuedByHand: { equals: true } }],
  [
    { formSubmission: { exists: false } },
    { queuedByHand: { not_equals: true } },
    { billParticipant: { exists: false } },
  ],
  [
    { formSubmission: { exists: false } },
    { queuedByHand: { not_equals: true } },
    { billParticipant: { exists: true } },
  ],
];

const hasValue = (value: unknown): boolean => value !== undefined && value !== null;

/** Where a mail stands in `QUEUE_ORDER`. */
const queuePositionOf = (
  email: Pick<OutgoingEmail, 'formSubmission' | 'billParticipant' | 'queuedByHand'>,
): number => {
  if (hasValue(email.formSubmission)) return 0;
  if (email.queuedByHand === true) return 1;
  return hasValue(email.billParticipant) ? 3 : 2;
};

/**
 * The oldest queued mails, at most as many as an hour's budget could ever send, without those
 * the server put off a moment ago.
 */
const findQueued = async (
  payload: Payload,
  kind: QueueClause[],
  limit: number,
): Promise<OutgoingEmail[]> => {
  const found = await payload.find({
    collection: 'outgoing-emails',
    where: {
      and: [
        { deliveryStatus: { equals: 'queued' } },
        ...kind,
        {
          or: [
            { smtpReceivedAt: { exists: false } },
            { smtpReceivedAt: { less_than: new Date(Date.now() - HOLD_MS).toISOString() } },
          ],
        },
      ],
    },
    sort: 'createdAt',
    limit,
  });
  return found.docs;
};

/**
 * How many queued mails the queue sends before this one: every mail of a kind that goes first,
 * and the older ones of its own kind.
 */
export const countQueuedAhead = async (
  payload: Payload,
  email: Pick<OutgoingEmail, 'createdAt' | 'formSubmission' | 'billParticipant' | 'queuedByHand'>,
): Promise<number> => {
  const position = queuePositionOf(email);
  const counts = await Promise.all(
    QUEUE_ORDER.slice(0, position + 1).map(async (kind, index) => {
      const older = index === position ? [{ createdAt: { less_than: email.createdAt } }] : [];
      const { totalDocs } = await payload.count({
        collection: 'outgoing-emails',
        where: { and: [{ deliveryStatus: { equals: 'queued' } }, ...kind, ...older] },
      });
      return totalDocs;
    }),
  );
  return counts.reduce((sum, count) => sum + count, 0);
};

/**
 * Sends queued mails in `QUEUE_ORDER` until the queue is empty or the hourly budget is used up.
 *
 * A mail is marked `pending` before it is handed to the mail server. A replica that dies in
 * between leaves that one mail in `pending` for a person to look at, which is the better
 * failure than a participant receiving a bill twice. Form mails are the exception and go
 * back into the queue, see `requeueAbandonedFormEmails`. The other way back to `queued` is
 * a failure that proves the server did not take the mail: it waits, and when the server takes
 * no mail at all, the whole queue holds for a while before it tries again.
 *
 * @param batchSize how many mails to look at in one run; an hour's budget is the most that could go out
 */
export const drainEmailOutbox = async (
  payload: Payload,
  batchSize: number,
  hooks: OutboxDrainHooks = {},
): Promise<OutboxDrainSummary> => {
  const summary: OutboxDrainSummary = { sent: 0, failed: 0, discarded: 0, budgetExhausted: false };

  // Both replicas pick up the same scheduled job, and two drains would each read the same
  // queued rows before either had marked one as taken.
  const token = randomUUID();
  const locked = await redis.set(DRAIN_LOCK_KEY, token, 'PX', DRAIN_LOCK_TTL_MS, 'NX');
  if (locked !== 'OK') return { ...summary, duplicate: true };

  try {
    const requeued = await requeueAbandonedFormEmails(payload);
    if (requeued > 0) summary.requeued = requeued;

    if ((await redis.get(HOLD_KEY)) !== null) return { ...summary, held: true };

    const queue: OutgoingEmail[] = [];
    for (const kind of QUEUE_ORDER) queue.push(...(await findQueued(payload, kind, batchSize)));

    for (const email of queue) {
      const staleReason = await hooks.staleReason?.(email);
      if (staleReason !== undefined) {
        await discardQueuedEmail(payload, email, staleReason);
        summary.discarded++;
        continue;
      }

      if (!(await reserveBackgroundEmail())) {
        summary.budgetExhausted = true;
        break;
      }

      // Its form or a person has sent it since this run read the queue.
      if (!(await claimQueuedEmail(payload, email.id))) continue;

      let delivered = false;
      try {
        const attachments = await loadQueuedAttachments(email);
        const result = await sendTrackedEmail(
          payload,
          {
            to: email.to,
            subject: email.subject,
            ...(typeof email.html === 'string' && email.html !== '' ? { html: email.html } : {}),
            ...(typeof email.text === 'string' && email.text !== '' ? { text: email.text } : {}),
            ...readQueuedHeaders(email.queuedHeaders),
            attachments,
          } as SendEmailOptions,
          formSubmissionIdOf(email),
          undefined,
          email.id,
          true,
        );
        delivered = result.success;
        if (result.serverUnavailable === true) {
          // Everything after this mail waits too. The mail itself does unless it was given up.
          summary.serverUnavailable = true;
          if (result.queued !== true) summary.failed += 1;
          await holdQueue(payload, email.id);
          break;
        }
        if (result.queued === true) {
          summary.postponed = (summary.postponed ?? 0) + 1;
          continue;
        }
      } catch (error) {
        payload.logger.error({
          'outgoing_email.id': email.id,
          err: mailErrorForLog(error),
          msg: 'Queued mail could not be sent.',
        });
        await payload.update({
          collection: 'outgoing-emails',
          id: email.id,
          data: { deliveryStatus: 'error' },
        });
      }

      // Kept after a failed send, so that "resend" on the row still carries them.
      if (delivered) {
        if (readStoredAttachments(email.queuedAttachments).length > 0) {
          await releaseAttachmentsOfSentEmail(payload, email.id);
        }
        summary.sent++;
      } else {
        summary.failed++;
      }
    }
  } finally {
    await redis.eval(RELEASE_SCRIPT, 1, DRAIN_LOCK_KEY, token);
  }

  return summary;
};
