jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
jest.mock('@/features/payload-cms/payload-cms/access-rules/roles', () => ({
  hasAccessToThis: (): boolean => true,
  Roles: { FullAdmin: 'full-admin' },
}));
jest.mock('@/features/payload-cms/payload-cms/utils/email-suppression', () => ({
  recipientAddresses: (field: unknown): string[] =>
    typeof field === 'string' && field !== '' ? field.split(', ') : [],
  splitSuppressedRecipients: (_payload: unknown, fields: unknown[]): Promise<unknown> => {
    const all = fields.flatMap((field) =>
      typeof field === 'string' && field !== '' ? field.split(', ') : [],
    );
    return Promise.resolve({
      deliverable: all.filter((address) => !address.startsWith('bounced')),
      suppressed: all.filter((address) => address.startsWith('bounced')),
    });
  },
  suppressedReason: (): string => '',
}));
const mockLoadQueuedAttachments = jest.fn();
const mockClaimEmailForResend = jest.fn();
const mockHoldQueue = jest.fn();
jest.mock('@/features/payload-cms/payload-cms/utils/email-outbox', () => ({
  readQueuedHeaders: (value: unknown): unknown => value ?? {},
  loadQueuedAttachments: (...args: unknown[]): unknown => mockLoadQueuedAttachments(...args),
  releaseQueuedAttachments: jest.fn(),
  claimEmailForResend: (...args: unknown[]): unknown => mockClaimEmailForResend(...args),
  holdQueue: (...args: unknown[]): unknown => mockHoldQueue(...args),
}));
const mockMarkBillMailQueuedByHand = jest.fn();
jest.mock('@/features/billing/services/bill-mail-status', () => ({
  billParticipantIdOf: (email: { billParticipant?: string }): string | undefined =>
    email.billParticipant,
  markBillMailQueuedByHand: (...args: unknown[]): unknown => mockMarkBillMailQueuedByHand(...args),
}));

import { resendOutgoingEmailHandler } from '@/features/payload-cms/payload-cms/endpoints/resend-outgoing-email';
import type { PayloadRequest } from 'payload';

const resend = async (
  mail: Record<string, unknown>,
  sendEmail: jest.Mock = jest.fn().mockResolvedValue({}),
): Promise<{ status: number; sendEmail: jest.Mock; update: jest.Mock; body: unknown }> => {
  const update = jest.fn().mockResolvedValue({});
  const request = {
    user: { id: 'admin' },
    routeParams: { id: 'mail-1' },
    payload: {
      findByID: jest.fn().mockResolvedValue({
        id: 'mail-1',
        to: 'eltern@example.com',
        subject: 'Rechnung',
        text: 'Im Anhang',
        ...mail,
      }),
      sendEmail,
      update,
      logger: { error: jest.fn(), info: jest.fn(), warn: jest.fn() },
    },
  } as unknown as PayloadRequest;
  const response = await resendOutgoingEmailHandler(request);
  return { status: response.status, sendEmail, update, body: await response.json() };
};

const refusedForLimit = (): jest.Mock =>
  jest
    .fn()
    .mockRejectedValue(
      new Error('554 5.7.0 The limit on the number of allowed outgoing messages was exceeded.'),
    );

describe('resending an outgoing email from its row', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockLoadQueuedAttachments.mockResolvedValue([]);
    mockClaimEmailForResend.mockResolvedValue(true);
  });

  it('refuses a bill mail that no longer has its PDF', async () => {
    mockLoadQueuedAttachments.mockResolvedValue([]);

    const { status, sendEmail } = await resend({ billParticipant: 'p1' });

    expect(status).toBe(409);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('resends a bill mail that still has its PDF', async () => {
    mockLoadQueuedAttachments.mockResolvedValue([
      { filename: 'rechnung.pdf', content: Buffer.from('') },
    ]);

    const { sendEmail } = await resend({ billParticipant: 'p1' });

    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it('resends any other mail without attachments', async () => {
    mockLoadQueuedAttachments.mockResolvedValue([]);

    const { sendEmail } = await resend({});

    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it('keeps the sender, the copies and the reply address the mail was written with', async () => {
    const queuedHeaders = {
      from: 'lager@example.com',
      cc: 'ressort@example.com',
      bcc: 'archiv@example.com',
      replyTo: 'besucher@example.com',
    };

    const { sendEmail } = await resend({ queuedHeaders });

    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining(queuedHeaders));
  });

  it('sends no copy to an address that bounced before', async () => {
    const { sendEmail } = await resend({
      queuedHeaders: { cc: 'bounced@example.com, ressort@example.com' },
    });

    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ to: ['eltern@example.com'], cc: ['ressort@example.com'] }),
    );
  });

  it('queues a mail the server refuses for its limit, ahead of scheduled mail', async () => {
    mockLoadQueuedAttachments.mockResolvedValue([
      { filename: 'rechnung.pdf', content: Buffer.from('') },
    ]);

    const { status, body, update } = await resend({ billParticipant: 'p1' }, refusedForLimit());

    expect(status).toBe(200);
    expect(body).toMatchObject({ success: false, queued: true });
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ deliveryStatus: 'queued', queuedByHand: true }) as unknown,
      }),
    );
    // the bill has to wait for the mail before the queue can see it
    expect(mockMarkBillMailQueuedByHand.mock.invocationCallOrder[0]).toBeLessThan(
      update.mock.invocationCallOrder[0] ?? 0,
    );
    expect(mockHoldQueue).toHaveBeenCalledTimes(1);
  });

  it('queues a mail while the server cannot be reached', async () => {
    const unreachable = Object.assign(new Error('connect ECONNREFUSED'), { syscall: 'connect' });

    const { body, update } = await resend({}, jest.fn().mockRejectedValue(unreachable));

    const [{ data }] = update.mock.calls[0] as [{ data: { smtpResults: unknown[] } }];
    expect(data.smtpResults).toEqual([expect.objectContaining({ temporary: true })]);

    expect(body).toMatchObject({ success: false, queued: true });
    expect(mockHoldQueue).toHaveBeenCalledTimes(1);
  });

  it('does not hold the queue when the server put off only this mail', async () => {
    const greylisted = Object.assign(new Error('450 Greylisted'), {
      command: 'RCPT TO',
      responseCode: 450,
    });

    const { body } = await resend({}, jest.fn().mockRejectedValue(greylisted));

    expect(body).toMatchObject({ success: false, queued: true });
    expect(mockHoldQueue).not.toHaveBeenCalled();
  });

  it('fails the mail of a bill that must not wait, such as a paid one', async () => {
    mockLoadQueuedAttachments.mockResolvedValue([
      { filename: 'rechnung.pdf', content: Buffer.from('') },
    ]);
    mockMarkBillMailQueuedByHand.mockRejectedValue(new Error('paid'));

    const { body, update } = await resend({ billParticipant: 'p1' }, refusedForLimit());

    expect(body).toMatchObject({ success: false, queued: false });
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ deliveryStatus: 'error' }) as unknown,
      }),
    );
  });

  it('shows a Besuchstag bill as waiting, so it is not mailed as a failed one again', async () => {
    const { update } = await resend({ visitDayBill: 'v1' }, refusedForLimit());

    expect(update).toHaveBeenCalledWith({
      collection: 'visit-day-bills',
      id: 'v1',
      data: { mailStatus: 'queued' },
    });
  });

  it.each(['queued', 'pending', 'error'])(
    'does not send a mail (%s) somebody else is sending',
    async (deliveryStatus) => {
      mockClaimEmailForResend.mockResolvedValue(false);

      const { status, sendEmail } = await resend({ deliveryStatus });

      expect(status).toBe(409);
      expect(sendEmail).not.toHaveBeenCalled();
    },
  );
});
