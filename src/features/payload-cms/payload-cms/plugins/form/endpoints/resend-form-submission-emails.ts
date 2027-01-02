import { hasAccessToThis, Roles } from '@/features/payload-cms/payload-cms/access-rules/roles';
import {
  createFormEmailRecord,
  isFormEmailUnderway,
  loadQueuedAttachments,
  readQueuedHeaders,
  sendFormEmail,
} from '@/features/payload-cms/payload-cms/utils/email-outbox';
import { mailErrorForLog } from '@/features/payload-cms/payload-cms/utils/mail-error-for-log';
import type {
  SendEmailOptions,
  TrackedEmailResult,
} from '@/features/payload-cms/payload-cms/utils/send-tracked-email';
import type { OutgoingEmail } from '@/features/payload-cms/payload-types';
import type { Payload, PayloadHandler } from 'payload';

interface ResendRequestBody {
  outgoingEmailIds?: unknown;
}

/**
 * Sends a mail of a submission again, as a new row, with the sender, copies, reply address and
 * attachments stored with it. The attachments of a mail that was delivered are no longer stored.
 *
 * A mail that still waits in the queue is sent from its own row, as the queue would send the
 * first one besides the new one. One that is being sent already is refused.
 */
const resendFormEmail = async (
  payload: Payload,
  outgoingEmail: OutgoingEmail,
  formSubmissionId: string,
): Promise<TrackedEmailResult> => {
  if (isFormEmailUnderway(outgoingEmail)) {
    return { success: false, outgoingEmailId: outgoingEmail.id, error: 'The mail is being sent.' };
  }
  const attachments = await loadQueuedAttachments(outgoingEmail);
  const email = {
    ...readQueuedHeaders(outgoingEmail.queuedHeaders),
    to: outgoingEmail.to,
    subject: outgoingEmail.subject,
    ...(typeof outgoingEmail.html === 'string' && outgoingEmail.html.length > 0
      ? { html: outgoingEmail.html }
      : {}),
    ...(attachments.length > 0 ? { attachments } : {}),
  } as SendEmailOptions;
  const rowId =
    outgoingEmail.deliveryStatus === 'queued'
      ? outgoingEmail.id
      : await createFormEmailRecord(payload, email, formSubmissionId);
  return sendFormEmail(payload, email, formSubmissionId, rowId);
};

export const resendFormSubmissionEmailsHandler: PayloadHandler = async (request) => {
  try {
    const hasAccess = hasAccessToThis({
      req: request,
      requiredRoles: [Roles.FullAdmin, Roles.WebCoreTeam],
    });
    if (!hasAccess) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = request.routeParams ?? {};
    if (typeof id !== 'string' || id.length === 0) {
      return Response.json({ error: 'Missing submission ID' }, { status: 400 });
    }

    const body = request.json
      ? ((await request.json().catch(() => {})) as ResendRequestBody | undefined)
      : undefined;
    const requestedIds = Array.isArray(body?.outgoingEmailIds)
      ? body.outgoingEmailIds.filter(
          (value): value is string => typeof value === 'string' && value.length > 0,
        )
      : [];

    if (requestedIds.length === 0) {
      return Response.json({ error: 'No emails selected' }, { status: 400 });
    }

    const outgoingEmails = await request.payload.find({
      collection: 'outgoing-emails',
      where: {
        and: [
          {
            id: {
              in: requestedIds,
            },
          },
          {
            formSubmission: {
              equals: id,
            },
          },
        ],
      },
      limit: requestedIds.length,
      depth: 0,
      overrideAccess: true,
    });

    const emailsById = new Map<string, OutgoingEmail>(
      outgoingEmails.docs.map((email) => [email.id, email]),
    );

    let sentCount = 0;
    let queuedCount = 0;
    let failedCount = 0;
    for (const emailId of requestedIds) {
      const outgoingEmail = emailsById.get(emailId);
      if (outgoingEmail === undefined) {
        continue;
      }

      try {
        const result = await resendFormEmail(request.payload, outgoingEmail, id);
        if (result.success) sentCount++;
        else if (result.queued === true) queuedCount++;
        else failedCount++;
      } catch (error) {
        // the other mails still go out, and the answer counts this one as failed
        failedCount++;
        request.payload.logger.error({
          'outgoing_email.id': emailId,
          'form_submission.id': id,
          err: mailErrorForLog(error),
          msg: 'A mail of a form submission could not be resent.',
        });
      }
    }

    return Response.json(
      { sentCount, queuedCount, failedCount },
      { status: sentCount + queuedCount === 0 ? 409 : 200 },
    );
  } catch (error: unknown) {
    request.payload.logger.error(
      { 'form_submission.id': request.routeParams?.['id'], err: mailErrorForLog(error) },
      'Failed to resend form submission emails',
    );
    return Response.json({ error: 'Internal Server Error' }, { status: 500 });
  }
};
