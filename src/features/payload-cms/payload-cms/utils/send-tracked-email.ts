import { environmentVariables } from '@/config/environment-variables';
import { appendSubmissionResults } from '@/features/payload-cms/payload-cms/utils/append-submission-results';
import { composeEmailBody } from '@/features/payload-cms/payload-cms/utils/email-body';
import {
  recipientAddresses,
  splitSuppressedRecipients,
  suppressedReason,
} from '@/features/payload-cms/payload-cms/utils/email-suppression';
import { mailErrorForLog } from '@/features/payload-cms/payload-cms/utils/mail-error-for-log';
import {
  isTimeToGiveUp,
  temporaryFailureOf,
  type TemporaryFailure,
} from '@/features/payload-cms/payload-cms/utils/temporary-failure';
import type { Payload } from 'payload';

export type SendEmailOptions = Parameters<Payload['sendEmail']>[0];

/**
 * What became of one tracked mail.
 *
 * An SMTP failure is recorded on the `outgoing-emails` row and does not throw, so a
 * caller that needs to know whether the mail actually left has to read this. The same
 * goes for a mail that was withheld because every recipient is suppressed.
 */
export interface TrackedEmailResult {
  success: boolean;
  outgoingEmailId: string;
  /** The SMTP error, when there was one. */
  error?: string;
  /**
   * Set when the mail server takes no mail at all right now: its limit of outgoing mail is
   * reached, or it cannot be reached. The next mail would fail the same way.
   */
  serverUnavailable?: boolean;
  /** Set when the mail waits in the queue after a temporary failure, and will be sent from there. */
  queued?: boolean;
}

export const sendTrackedEmail = async (
  payload: Payload,
  emailOptions: SendEmailOptions,
  formSubmissionId?: string,
  /** One participation, or the several a reminder to a Hof's Adressverwalter covers. */
  billParticipantId?: string | string[],
  existingOutgoingEmailId?: string,
  /**
   * For the outgoing queue: a mail the server surely did not take, and may take later, goes
   * back to `queued` instead of turning `error`, so a bill waiting for it is not marked
   * failed and the queue sends it once the server takes mail again. After a day of failures
   * other than the server's limit it turns `error` all the same. A function is
   * asked for what the row needs to be sent from the queue later, like the attachments of
   * a mail that was not queued to begin with; it is written with the same update.
   */
  deferOnTemporaryFailure: boolean | (() => Promise<Record<string, unknown>>) = false,
): Promise<TrackedEmailResult> => {
  const options = emailOptions as unknown as {
    to?: string | string[];
    cc?: unknown;
    bcc?: unknown;
    subject?: string;
    html?: string;
    text?: string;
  };
  let to = 'unknown';

  if (typeof options.to === 'string') {
    to = options.to;
  } else if (Array.isArray(options.to)) {
    to = options.to.join(', ');
  }

  const subject = options.subject ?? 'No Subject';
  // Both parts, with the signature filled in. Done here because every mail passes through,
  // whether written as HTML (the forms) or as text (the billing).
  const body = await composeEmailBody(payload, { html: options.html, text: options.text });

  let outgoingEmailId = existingOutgoingEmailId;
  // On every line this mail logs, so a search for any of the ids finds them all.
  const logFields = (): Record<string, unknown> => ({
    'outgoing_email.id': outgoingEmailId,
    'form_submission.id': formSubmissionId,
    'bill_participant.id': billParticipantId,
  });

  if (!outgoingEmailId) {
    // 1. Create the outgoing-emails record first
    const data: {
      to: string;
      subject: string;
      html?: string;
      text?: string;
      formSubmission?: string;
      billParticipant?: string;
      billParticipants?: string[];
      deliveryStatus: 'pending' | 'success' | 'error';
    } = {
      to,
      subject,
      ...body,
      deliveryStatus: 'pending',
    };

    if (typeof formSubmissionId === 'string' && formSubmissionId.length > 0) {
      data.formSubmission = formSubmissionId;
    }
    if (typeof billParticipantId === 'string' && billParticipantId.length > 0) {
      data.billParticipant = billParticipantId;
    } else if (Array.isArray(billParticipantId) && billParticipantId.length > 0) {
      data.billParticipants = billParticipantId;
    }

    try {
      const outgoingEmailDocument = await payload.create({
        collection: 'outgoing-emails',
        data,
      });
      outgoingEmailId = outgoingEmailDocument.id;
    } catch (error) {
      payload.logger.error({
        ...logFields(),
        err: mailErrorForLog(error),
        msg: 'Failed to create outgoing-emails record before sending email.',
      });
      // Even if it fails, we shouldn't necessarily crash the email sending, but we can't track it properly with DSN without an ID.
      // We'll proceed sending it without DSN tracking ID just to be safe it sends, or we can throw. Throwing is safer for ensuring tracking.
      throw new Error(`Could not create outgoing email record: ${String(error)}`);
    }
  }

  // 2. Send the email with DSN tracking, to everyone who has not bounced for good before
  let deliverable: string[] = [];
  let copies: { cc?: string[]; bcc?: string[] } = {};
  let suppressed: string[] = [];
  let isWithheld = false;

  let success = false;
  let responseOrError: unknown;
  let temporaryFailure: TemporaryFailure | undefined;

  try {
    // Inside the catch on purpose: a mail whose recipients could not be checked is not
    // sent, and its row has to say so rather than stay `pending`.
    // Copies count too: an address that must get no mail must not get it as a copy either.
    const everyone = await splitSuppressedRecipients(payload, [
      options.to,
      options.cc,
      options.bcc,
    ]);
    ({ suppressed } = everyone);
    const allowed = (field: unknown): string[] =>
      recipientAddresses(field).filter((address) => !suppressed.includes(address));
    deliverable = allowed(options.to);
    copies = {
      ...(options.cc !== undefined && { cc: allowed(options.cc) }),
      ...(options.bcc !== undefined && { bcc: allowed(options.bcc) }),
    };
    isWithheld = suppressed.length > 0 && everyone.deliverable.length === 0;

    if (isWithheld) {
      // Not logged as an error: this is the list doing its job, and the row says why.
      responseOrError = suppressedReason(suppressed);
    } else {
      responseOrError = await payload.sendEmail({
        ...emailOptions,
        ...body,
        ...(suppressed.length > 0 ? { to: deliverable, ...copies } : {}),
        ...(typeof environmentVariables.SMTP_USER === 'string' &&
        environmentVariables.SMTP_USER.length > 0
          ? {
              dsn: {
                id: String(outgoingEmailId),
                return: 'headers',
                // No `recipient`: that is the ORCPT a server echoes back as the original
                // recipient, not the address the report is sent to. Reports go to the
                // envelope sender anyway.
                notify: ['success', 'failure', 'delay'],
              },
            }
          : {}),
      });
      success = true;
    }
  } catch (error: unknown) {
    success = false;
    responseOrError = error instanceof Error ? error.message : String(error);
    temporaryFailure = temporaryFailureOf(error);
    const loggedError = mailErrorForLog(error);
    payload.logger.error({
      ...logFields(),
      'smtp.error_code': loggedError.code,
      'smtp.response_code': loggedError.responseCode,
      err: loggedError,
      msg: 'Tracked email could not be sent.',
    });
  }
  const isPartlyWithheld = suppressed.length > 0 && !isWithheld;
  let deliveryStatus: 'success' | 'queued' | 'error' = success ? 'success' : 'error';
  let deferredData: Record<string, unknown> = {};
  if (deferOnTemporaryFailure !== false && temporaryFailure !== undefined) {
    try {
      const row = await payload.findByID({ collection: 'outgoing-emails', id: outgoingEmailId });
      if (temporaryFailure === 'limit' || !isTimeToGiveUp(row.smtpResults)) {
        if (typeof deferOnTemporaryFailure === 'function') {
          deferredData = await deferOnTemporaryFailure();
        }
        deliveryStatus = 'queued';
      }
    } catch (error) {
      // Without what it needs to be sent later, the mail stays failed for a person to resend.
      payload.logger.error({
        ...logFields(),
        err: mailErrorForLog(error),
        msg: 'Could not queue a mail the server did not take for now.',
      });
    }
  }

  // 3. Prepare the SMTP result
  const smtpResult: Record<string, unknown> = {
    success,
    to: isPartlyWithheld ? deliverable.join(', ') : to,
    // A resend reuses this mail's id. The time tells its reports apart from this send's.
    sentAt: new Date().toISOString(),
    ...(temporaryFailure === 'server' || temporaryFailure === 'mail' ? { temporary: true } : {}),
  };
  // When the mail still went to the others, the ones left out get an entry of their own.
  const newResults = isPartlyWithheld
    ? [
        { success: false, to: suppressed.join(', '), error: suppressedReason(suppressed) },
        smtpResult,
      ]
    : [smtpResult];

  if (success) {
    smtpResult['response'] = responseOrError;
  } else {
    smtpResult['error'] = responseOrError;
  }

  // 4. Update the outgoing-email record with the SMTP result
  let isQueued = false;
  try {
    const existing = (await payload.findByID({
      collection: 'outgoing-emails',
      id: outgoingEmailId,
    })) as { smtpResults?: unknown[] };
    const results = Array.isArray(existing.smtpResults) ? [...existing.smtpResults] : [];
    results.push(...newResults);

    await payload.update({
      collection: 'outgoing-emails',
      id: outgoingEmailId,
      data: {
        // a record written before sending, by the forms or the queue, gets what was sent
        ...body,
        smtpResults: results,
        rawSmtpResults: results,
        deliveryStatus,
        ...deferredData,
        smtpReceivedAt: new Date().toISOString(),
      },
    });
    isQueued = deliveryStatus === 'queued';
  } catch (error) {
    payload.logger.error({
      ...logFields(),
      err: mailErrorForLog(error),
      msg: 'Failed to update outgoing-emails record with smtp results.',
    });
  }

  // 5. If this is linked to a form submission, update its SMTP results as well
  if (typeof formSubmissionId === 'string' && formSubmissionId.length > 0) {
    try {
      await appendSubmissionResults(payload, formSubmissionId, newResults);
    } catch (error) {
      payload.logger.error({
        ...logFields(),
        err: mailErrorForLog(error),
        msg: 'Failed to update form-submissions record with smtp results.',
      });
    }
  }

  return {
    success,
    outgoingEmailId: String(outgoingEmailId),
    ...(success ? {} : { error: String(responseOrError) }),
    ...(temporaryFailure === 'limit' || temporaryFailure === 'server'
      ? { serverUnavailable: true }
      : {}),
    ...(isQueued ? { queued: true } : {}),
  };
};
