import { environmentVariables } from '@/config/environment-variables';
import { hasAccessToThis, Roles } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { composeEmailBody } from '@/features/payload-cms/payload-cms/utils/email-body';
import {
  claimQueuedEmail,
  holdQueue,
  loadQueuedAttachments,
  readQueuedHeaders,
  releaseQueuedAttachments,
} from '@/features/payload-cms/payload-cms/utils/email-outbox';
import {
  recipientAddresses,
  splitSuppressedRecipients,
  suppressedReason,
} from '@/features/payload-cms/payload-cms/utils/email-suppression';
import { mailErrorForLog } from '@/features/payload-cms/payload-cms/utils/mail-error-for-log';
import { isRateLimitRejection } from '@/features/payload-cms/payload-cms/utils/rate-limit-rejection';
import type { SendEmailOptions } from '@/features/payload-cms/payload-cms/utils/send-tracked-email';
import type { OutgoingEmail } from '@/features/payload-cms/payload-types';
import type { Payload, PayloadHandler } from 'payload';

/**
 * Tells the bill a mail carries that the mail now waits in the queue. Throws when the mail must
 * not wait there, such as the mail of a bill that has been replaced.
 */
const markBillQueued = async (payload: Payload, email: OutgoingEmail): Promise<void> => {
  // Imported lazily, because the billing collections import this endpoint's collection.
  const { billParticipantIdOf, markBillMailQueuedByHand } =
    await import('@/features/billing/services/bill-mail-status');
  const participantId = billParticipantIdOf(email);
  if (participantId !== undefined) await markBillMailQueuedByHand(payload, participantId, email);

  const visitDayBillId =
    typeof email.visitDayBill === 'string' ? email.visitDayBill : email.visitDayBill?.id;
  if (visitDayBillId !== undefined) {
    await payload.update({
      collection: 'visit-day-bills',
      id: visitDayBillId,
      data: { mailStatus: 'queued' },
    });
  }
};

export const resendOutgoingEmailHandler: PayloadHandler = async (request) => {
  const { payload, user, routeParams } = request;
  const id = routeParams?.['id'];

  if (!user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const hasAccess = hasAccessToThis({
    req: request,
    requiredRoles: [Roles.FullAdmin],
  });
  if (!hasAccess) {
    return Response.json({ error: 'Unauthorized' }, { status: 403 });
  }

  if (typeof id !== 'string' || id.length === 0) {
    return Response.json({ error: 'Missing ID' }, { status: 400 });
  }

  try {
    const emailDocument = await payload.findByID({
      collection: 'outgoing-emails',
      id,
    });

    // A resend is no way around the suppression list. Deleting the entry is.
    // Copies count too: an address that must get no mail must not get it as a copy either.
    const headers = readQueuedHeaders(emailDocument.queuedHeaders);
    const everyone = await splitSuppressedRecipients(payload, [
      emailDocument.to,
      headers.cc,
      headers.bcc,
    ]);
    const { suppressed } = everyone;
    if (suppressed.length > 0 && everyone.deliverable.length === 0) {
      return Response.json({ error: suppressedReason(suppressed) }, { status: 409 });
    }
    const allowed = (field: unknown): string[] =>
      recipientAddresses(field).filter((address) => !suppressed.includes(address));
    const deliverable = allowed(emailDocument.to);

    // A mail that is still queued, or that failed on its way out of the queue, has its
    // attachments waiting. Resending it means "send it now", attachments included.
    const attachments = await loadQueuedAttachments(emailDocument);

    // A bill mail is its PDF, and only a queued one keeps it. Resent without it, the mail
    // would read as delivered to billing and clear the review its failure raised, while the
    // participant still has no bill.
    const isBillMail =
      emailDocument.billParticipant !== null && emailDocument.billParticipant !== undefined;
    if (isBillMail && attachments.length === 0) {
      return Response.json(
        {
          error:
            'Diese Rechnungs-E-Mail hat ihr PDF nicht mehr. Bitte die Rechnung unter ' +
            '«Lager · Rechnungen» über «Email senden» erneut versenden.',
        },
        { status: 409 },
      );
    }

    // Both parts and the signature, like a first send: a record from before both were stored
    // has only one of them, and may still hold the placeholder
    const body = await composeEmailBody(payload, {
      html: emailDocument.html ?? undefined,
      text: emailDocument.text ?? undefined,
    });
    const emailOptions = {
      ...headers,
      ...(suppressed.length > 0 ? { cc: allowed(headers.cc), bcc: allowed(headers.bcc) } : {}),
      to: suppressed.length > 0 ? deliverable : emailDocument.to,
      subject: emailDocument.subject,
      ...(attachments.length > 0 ? { attachments } : {}),
      ...body,
      ...(typeof environmentVariables.SMTP_USER === 'string' &&
      environmentVariables.SMTP_USER.length > 0
        ? {
            dsn: {
              id: String(id),
              return: 'headers',
              // No `recipient`: that is the ORCPT a server echoes back as the original
              // recipient, not the address the report is sent to. Reports go to the
              // envelope sender anyway.
              notify: ['success', 'failure', 'delay'],
            },
          }
        : {}),
    };

    if (emailDocument.deliveryStatus === 'queued' && !(await claimQueuedEmail(payload, id))) {
      return Response.json({ error: 'Diese E-Mail wird gerade versendet.' }, { status: 409 });
    }

    let success = false;
    let responseOrError: unknown;

    try {
      const emailPromise = await payload.sendEmail(emailOptions as SendEmailOptions);
      success = true;
      responseOrError = emailPromise;
    } catch (error: unknown) {
      success = false;
      responseOrError = error instanceof Error ? error.message : String(error);
      const loggedError = mailErrorForLog(error);
      payload.logger.error({
        'outgoing_email.id': id,
        'smtp.error_code': loggedError.code,
        'smtp.response_code': loggedError.responseCode,
        err: loggedError,
        msg: 'Tracked email could not be resent.',
      });
    }

    let deliveryStatus: 'success' | 'queued' | 'error' = success ? 'success' : 'error';
    if (!success && isRateLimitRejection(responseOrError)) {
      try {
        await markBillQueued(payload, emailDocument);
        deliveryStatus = 'queued';
      } catch (error) {
        payload.logger.error({
          'outgoing_email.id': id,
          err: mailErrorForLog(error),
          msg: 'Could not queue a resent mail after the server refused it for its limit.',
        });
      }
      await holdQueue(payload, id);
    }

    const smtpResult: Record<string, unknown> = {
      success,
      to: suppressed.length > 0 ? deliverable.join(', ') : emailDocument.to,
      retriggeredBy: user.id,
      retriggeredAt: new Date().toISOString(),
    };

    if (success) {
      smtpResult['response'] = responseOrError;
    } else {
      smtpResult['error'] = responseOrError;
    }

    // Use rawSmtpResults to avoid copying computed/ephemeral hooks data (like parsedDsn) from smtpResults
    const results = Array.isArray(emailDocument.rawSmtpResults)
      ? [...emailDocument.rawSmtpResults]
      : [];
    // The recipients left out get an entry of their own. It goes first, because the resend
    // button is offered for as long as the last entry is a failed send.
    const newResults =
      suppressed.length > 0
        ? [
            { success: false, to: suppressed.join(', '), error: suppressedReason(suppressed) },
            smtpResult,
          ]
        : [smtpResult];
    results.push(...newResults);

    await payload.update({
      collection: 'outgoing-emails',
      id,
      data: {
        smtpResults: results,
        rawSmtpResults: results,
        deliveryStatus,
        ...(deliveryStatus === 'queued' ? { queuedByHand: true } : {}),
        smtpReceivedAt: new Date().toISOString(),
        lastRetriggeredBy: user.id,
      },
    });
    if (success) await releaseQueuedAttachments(payload, emailDocument);

    // Sync with Form Submission if it exists
    const formSubmissionRelated = emailDocument.formSubmission;
    const formSubmissionId =
      typeof formSubmissionRelated === 'string'
        ? formSubmissionRelated
        : (formSubmissionRelated as { id?: string } | undefined)?.id;

    if (typeof formSubmissionId === 'string' && formSubmissionId.length > 0) {
      try {
        const submission = (await payload.findByID({
          collection: 'form-submissions',
          id: formSubmissionId,
        })) as { smtpResults?: unknown[] };

        const subResults = Array.isArray(submission.smtpResults) ? [...submission.smtpResults] : [];
        subResults.push(...newResults);

        await payload.update({
          collection: 'form-submissions',
          id: formSubmissionId,
          data: {
            smtpResults: subResults,
          },
        });
      } catch (error) {
        payload.logger.error({
          'outgoing_email.id': id,
          'form_submission.id': formSubmissionId,
          err: mailErrorForLog(error),
          msg: 'Failed to update form-submissions record with resent SMTP results in resendOutgoingEmailHandler.',
        });
      }
    }

    return Response.json({
      success,
      queued: deliveryStatus === 'queued',
      result: smtpResult,
      ...(success ? {} : { error: String(responseOrError) }),
    });
  } catch (error) {
    payload.logger.error({
      'outgoing_email.id': id,
      err: mailErrorForLog(error),
      msg: 'Error in resendOutgoingEmailHandler',
    });
    return Response.json({ error: String(error) }, { status: 500 });
  }
};
