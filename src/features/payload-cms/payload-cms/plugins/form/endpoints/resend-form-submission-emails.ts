import { hasAccessToThis, Roles } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { sendEmailByHand } from '@/features/payload-cms/payload-cms/utils/email-outbox';
import { mailErrorForLog } from '@/features/payload-cms/payload-cms/utils/mail-error-for-log';
import type { OutgoingEmail } from '@/features/payload-cms/payload-types';
import type { PayloadHandler } from 'payload';

interface ResendRequestBody {
  outgoingEmailIds?: unknown;
}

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

      const result = await sendEmailByHand(
        request.payload,
        {
          to: outgoingEmail.to,
          subject: outgoingEmail.subject,
          ...(typeof outgoingEmail.html === 'string' && outgoingEmail.html.length > 0
            ? { html: outgoingEmail.html }
            : {}),
        },
        { formSubmissionId: id },
      );
      if (result.success) sentCount++;
      else if (result.queued === true) queuedCount++;
      else failedCount++;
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
