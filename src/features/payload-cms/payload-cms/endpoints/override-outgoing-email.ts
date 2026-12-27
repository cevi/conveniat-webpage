import { hasAccessToThis, Roles } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { releaseQueuedAttachments } from '@/features/payload-cms/payload-cms/utils/email-outbox';
import { mailErrorForLog } from '@/features/payload-cms/payload-cms/utils/mail-error-for-log';
import type { PayloadHandler } from 'payload';

export const overrideOutgoingEmailStatusHandler: PayloadHandler = async (request) => {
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

  // `user` is widened to `User | PayloadMcpApiKey` by the MCP plugin's API key
  // collection, which carries no email — fall back to the id so the audit trail
  // is never empty.
  const actingAdmin = 'email' in user ? user.email : String(user.id);

  if (typeof id !== 'string' || id.length === 0) {
    return Response.json({ error: 'Missing ID' }, { status: 400 });
  }

  // Parse target status from request body
  let body: { status?: 'success' | 'error' } = {};
  try {
    body = request.json
      ? ((await request.json()) as { status?: 'success' | 'error' })
      : ((request as unknown as { data?: { status?: 'success' | 'error' } }).data ?? {});
  } catch {
    // Empty or malformed body
  }

  const targetStatus = body.status;
  if (targetStatus !== 'success' && targetStatus !== 'error') {
    return Response.json({ error: 'Invalid or missing target status' }, { status: 400 });
  }

  try {
    const emailDocument = await payload.findByID({
      collection: 'outgoing-emails',
      id,
    });

    const isSuccess = targetStatus === 'success';

    // Append manual override events to both SMTP and DSN status
    const manualResult: Record<string, unknown> = {
      success: isSuccess,
      to: emailDocument.to,
      retriggeredBy: user.id,
      retriggeredAt: new Date().toISOString(),
      manualOverride: true,
      response: {
        response: isSuccess
          ? `Status manually set to SUCCESS by Admin ${actingAdmin} (${user.id})`
          : `Status manually set to ERROR by Admin ${actingAdmin} (${user.id})`,
      },
      bounceReport: false, // For SMTP status
    };

    const manualDsnResult: Record<string, unknown> = {
      success: isSuccess,
      to: emailDocument.to,
      retriggeredBy: user.id,
      retriggeredAt: new Date().toISOString(),
      manualOverride: true,
      bounceReport: true, // For DSN status
      parsedDsn: {
        action: isSuccess ? 'delivered' : 'failed',
        status: isSuccess ? '2.0.0' : '5.0.0',
        diagnosticCode: isSuccess
          ? `Manually marked as SUCCESS by Admin ${actingAdmin}`
          : `Manually marked as ERROR by Admin ${actingAdmin}`,
        actionDate: new Date().toISOString(),
      },
      response: {
        response: isSuccess
          ? `DSN manually set to SUCCESS by Admin ${actingAdmin} (${user.id})`
          : `DSN manually set to ERROR by Admin ${actingAdmin} (${user.id})`,
      },
    };

    // Use rawSmtpResults
    const results = Array.isArray(emailDocument.rawSmtpResults)
      ? [...emailDocument.rawSmtpResults]
      : [];

    // Append both the SMTP and DSN overrides so that both states resolve perfectly in the UI
    results.push(manualResult, manualDsnResult);

    await payload.update({
      collection: 'outgoing-emails',
      id,
      data: {
        smtpResults: results,
        rawSmtpResults: results,
        deliveryStatus: targetStatus,
        smtpReceivedAt: new Date().toISOString(),
        dsnReceivedAt: new Date().toISOString(),
        lastRetriggeredBy: user.id,
      },
    });
    // Overriding a queued mail takes it out of the queue, so its stored attachments go too.
    await releaseQueuedAttachments(payload, emailDocument);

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
        subResults.push(manualResult, manualDsnResult);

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
          msg: 'Failed to update form-submissions record with overridden SMTP results in overrideOutgoingEmailStatusHandler.',
        });
      }
    }

    return Response.json({
      success: true,
      deliveryStatus: targetStatus,
    });
  } catch (error) {
    payload.logger.error({
      'outgoing_email.id': id,
      err: mailErrorForLog(error),
      msg: 'Error in overrideOutgoingEmailStatusHandler',
    });
    return Response.json({ error: String(error) }, { status: 500 });
  }
};
