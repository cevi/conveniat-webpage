jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { APP_HOST_URL: 'https://conveniat27.ch' },
}));
jest.mock('@payload-config', () => ({ default: {} }), { virtual: true });
jest.mock('@/features/payload-cms/payload-cms/access-rules/roles', () => ({
  hasAccessToThis: (): boolean => true,
  Roles: { FullAdmin: 'full-admin' },
}));
jest.mock('@/lib/s3', () => ({ s3Client: { send: jest.fn() } }));
jest.mock('@/lib/background-email-budget', () => ({ reserveBackgroundEmail: jest.fn() }));
const mockRedisCall = jest.fn();
jest.mock('@/lib/db/redis', () => ({
  redis: { zrem: (...arguments_: unknown[]): unknown => mockRedisCall(...arguments_) },
}));
jest.mock('@/features/payload-cms/payload-cms/utils/phone-link-html-converter', () => ({
  phoneLinkHTMLConverters: {},
}));
// `@payloadcms/richtext-lexical` ships ESM only, which Jest cannot require
jest.mock('@payloadcms/richtext-lexical/html', () => ({
  defaultHTMLConverters: {},
  convertLexicalToHTML: (): string => '',
}));
const mockGetPayload = jest.fn();
jest.mock('payload', () => ({ getPayload: (): unknown => mockGetPayload() }));

import { resendOutgoingEmailHandler } from '@/features/payload-cms/payload-cms/endpoints/resend-outgoing-email';
import { beforeEmailChangeHook } from '@/features/payload-cms/payload-cms/plugins/form/fix-links-in-mails';
import { sendApprovalEmail } from '@/features/payload-cms/payload-cms/plugins/form/hooks/send-approval-email';
import { applyDeliveryReport } from '@/features/payload-cms/payload-cms/utils/email-suppression';
import { customPayloadLoggerConfig } from '@/features/payload-cms/payload-cms/utils/job-logger';
import { sendTrackedEmail } from '@/features/payload-cms/payload-cms/utils/send-tracked-email';
import type { FormattedEmail } from '@payloadcms/plugin-form-builder/types';
import type { Payload, PayloadRequest } from 'payload';
import { pino } from 'pino';

const ADDRESS = 'muster.person@example.org';
const REPLY = `550 5.1.1 <${ADDRESS}> unknown user`;

/** Built like nodemailer builds the error of a mail no recipient of which was accepted. */
const smtpError = (): Error => {
  const refusal = (): Error =>
    Object.assign(new Error(`Can't send mail - all recipients were rejected: ${REPLY}`), {
      code: 'EENVELOPE',
      response: REPLY,
      responseCode: 550,
      command: 'RCPT TO',
    });
  return Object.assign(refusal(), {
    rejected: [ADDRESS],
    rejectedErrors: [Object.assign(refusal(), { recipient: ADDRESS })],
  });
};

/** A database error that quotes the document it could not write. */
const databaseError = (): Error =>
  Object.assign(new Error(`Cast to String failed for value "${ADDRESS}"`), {
    value: ADDRESS,
    cause: new Error(`invalid value ${ADDRESS}`),
  });

interface World {
  payload: Payload;
  create: jest.Mock;
  update: jest.Mock;
  sendEmail: jest.Mock;
  /** The lines as they reach stdout and Loki. */
  lines: string[];
}

const world = (): World => {
  const lines: string[] = [];
  const create = jest.fn().mockResolvedValue({ id: 'mail-1' });
  const update = jest.fn().mockResolvedValue({});
  const sendEmail = jest.fn().mockRejectedValue(smtpError());
  const payload = {
    logger: pino(customPayloadLoggerConfig.options, {
      write: (line: string) => lines.push(line),
    }),
    create,
    update,
    db: { updateOne: update },
    sendEmail,
    find: jest.fn().mockResolvedValue({ docs: [], totalDocs: 0 }),
    findGlobal: jest.fn().mockResolvedValue({}),
    findByID: jest.fn(({ collection }: { collection: string }) =>
      Promise.resolve(
        collection === 'forms'
          ? { id: 'form-1', emails: [{}], approvalEmails: [{ emailTo: ADDRESS }] }
          : { id: 'mail-1', to: ADDRESS, subject: 'Anmeldung', text: 'Hallo' },
      ),
    ),
  } as unknown as Payload;
  mockGetPayload.mockResolvedValue(payload);
  return { payload, create, update, sendEmail, lines };
};

/** Lets the sending that the form hooks leave running in the background finish. */
const backgroundWork = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 20));

/** The logged records, once none of them turned out to carry the address. */
const recordsWithoutAddress = (lines: string[]): Record<string, unknown>[] => {
  expect(lines).not.toHaveLength(0);
  expect(lines.join('')).not.toContain('muster.person');
  return lines.map((line) => JSON.parse(line) as Record<string, unknown>);
};

const submitForm = async (payload: Payload): Promise<void> => {
  mockGetPayload.mockResolvedValue(payload);
  await beforeEmailChangeHook(
    [{ to: ADDRESS, subject: 'Anmeldung', html: '' } as unknown as FormattedEmail],
    {
      doc: { id: 'submission-1', form: 'form-1', submissionData: [] },
    } as unknown as Parameters<typeof beforeEmailChangeHook>[1],
  );
  await backgroundWork();
};

const approveSubmission = async (payload: Payload): Promise<void> => {
  await sendApprovalEmail({
    doc: { id: 'submission-1', form: 'form-1', approved: true, submissionData: [] },
    previousDoc: { approved: false },
    req: { payload },
  } as unknown as Parameters<typeof sendApprovalEmail>[0]);
  await backgroundWork();
};

describe('the log of a mail that failed', () => {
  it('names the mail and why the server refused it, not the recipient', async () => {
    const { payload, lines } = world();

    const result = await sendTrackedEmail(payload, { to: ADDRESS, subject: 'Anmeldung' });

    expect(recordsWithoutAddress(lines)).toEqual([
      expect.objectContaining({
        'outgoing_email.id': 'mail-1',
        'smtp.error_code': 'EENVELOPE',
        'smtp.response_code': 550,
        err: expect.objectContaining({
          command: 'RCPT TO',
          response: '550 5.1.1 <[address]> unknown user',
          stack: expect.stringContaining('mail-logs.test') as unknown,
        }) as unknown,
      }),
    ]);
    // The row keeps the server's own words for the editors.
    expect(result.error).toContain(ADDRESS);
  });

  it('names the mail when its row could not be updated', async () => {
    const { payload, update, lines } = world();
    update.mockRejectedValue(databaseError());

    await sendTrackedEmail(payload, { to: ADDRESS, subject: 'Anmeldung' }, 'submission-1');

    const records = recordsWithoutAddress(lines);
    expect(records).toHaveLength(3);
    for (const record of records) {
      expect(record).toMatchObject({
        'outgoing_email.id': 'mail-1',
        'form_submission.id': 'submission-1',
      });
    }
  });

  it('names the mail that was resent from its row', async () => {
    const { payload, lines } = world();

    await resendOutgoingEmailHandler({
      user: { id: 'admin' },
      routeParams: { id: 'mail-1' },
      payload,
    } as unknown as PayloadRequest);

    expect(recordsWithoutAddress(lines)[0]).toMatchObject({
      'outgoing_email.id': 'mail-1',
      'smtp.response_code': 550,
    });
  });

  it.each([
    ['a form', submitForm],
    ['an approval', approveSubmission],
  ])('names the submission when the mail of %s got no row', async (_name, send) => {
    const { payload, create, lines } = world();
    create.mockRejectedValue(databaseError());

    await send(payload);

    const records = recordsWithoutAddress(lines);
    expect(records).toHaveLength(3);
    for (const record of records) {
      expect(record).toMatchObject({ 'form_submission.id': 'submission-1' });
    }
  });

  it('names the mail whose bounce could not be counted in Redis', async () => {
    const { payload, lines } = world();
    // ioredis puts the command on the error, and the key carries the address
    mockRedisCall.mockRejectedValue(
      Object.assign(new Error('OOM command not allowed'), {
        command: { name: 'zrem', args: [`mail:delivered:${ADDRESS}`, 'mail-1'] },
      }),
    );

    await applyDeliveryReport(
      payload,
      { id: 'mail-1', to: ADDRESS, sentAt: 0 },
      { email: ADDRESS, action: 'failed', status: '5.2.2' },
    );

    expect(recordsWithoutAddress(lines)[0]).toMatchObject({ 'outgoing_email.id': 'mail-1' });
  });
});
