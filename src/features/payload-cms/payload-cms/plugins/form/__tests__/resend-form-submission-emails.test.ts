jest.mock('@/features/payload-cms/payload-cms/access-rules/roles', () => ({
  hasAccessToThis: (): boolean => true,
  Roles: { FullAdmin: 'full-admin', WebCoreTeam: 'web-core-team' },
}));
const mockCreateFormEmailRecord = jest.fn();
const mockSendFormEmail = jest.fn();
const mockLoadQueuedAttachments = jest.fn();
jest.mock('@/features/payload-cms/payload-cms/utils/email-outbox', () => ({
  createFormEmailRecord: (...args: unknown[]): unknown => mockCreateFormEmailRecord(...args),
  isFormEmailUnderway: (email: { deliveryStatus?: string }): boolean =>
    email.deliveryStatus === 'pending',
  loadQueuedAttachments: (...args: unknown[]): unknown => mockLoadQueuedAttachments(...args),
  readQueuedHeaders: (value: unknown): unknown => value ?? {},
  sendFormEmail: (...args: unknown[]): unknown => mockSendFormEmail(...args),
}));

import { resendFormSubmissionEmailsHandler } from '@/features/payload-cms/payload-cms/plugins/form/endpoints/resend-form-submission-emails';
import type { PayloadRequest } from 'payload';

const resend = async (
  ids: string[],
  mail: Record<string, unknown> = {},
): Promise<{ status: number; body: unknown }> => {
  const response = await resendFormSubmissionEmailsHandler({
    routeParams: { id: 'submission-1' },
    json: () => Promise.resolve({ outgoingEmailIds: ids }),
    payload: {
      find: () =>
        Promise.resolve({
          docs: ids.map((id) => ({
            id,
            to: 'uster@example.com',
            subject: 'Bestätigung',
            ...mail,
          })),
        }),
      logger: { error: jest.fn() },
    },
  } as unknown as PayloadRequest);
  return { status: response.status, body: await response.json() };
};

describe('resending the mails of a form submission', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockCreateFormEmailRecord.mockResolvedValue('new-row');
    mockLoadQueuedAttachments.mockResolvedValue([]);
  });

  it('says how many were sent, how many wait in the queue and how many failed', async () => {
    mockSendFormEmail
      .mockResolvedValueOnce({ success: true })
      .mockResolvedValueOnce({ success: false, serverUnavailable: true, queued: true })
      .mockResolvedValueOnce({ success: false, error: '550' });

    await expect(resend(['a', 'b', 'c'])).resolves.toEqual({
      status: 200,
      body: { sentCount: 1, queuedCount: 1, failedCount: 1 },
    });
  });

  it('does not answer ok when no mail was sent', async () => {
    mockSendFormEmail.mockResolvedValueOnce({ success: false, error: '550' });

    await expect(resend(['a'])).resolves.toMatchObject({ status: 409 });
  });

  it('still sends the other mails when the attachments of one cannot be read', async () => {
    mockLoadQueuedAttachments.mockRejectedValueOnce(new Error('NoSuchKey'));
    mockSendFormEmail.mockResolvedValue({ success: true });

    await expect(resend(['a', 'b'])).resolves.toEqual({
      status: 200,
      body: { sentCount: 1, queuedCount: 0, failedCount: 1 },
    });
  });

  it('sends the mail with the envelope and the attachments it was written with', async () => {
    const attachments = [{ filename: 'plan.pdf', content: Buffer.from([1]) }];
    const queuedHeaders = {
      from: 'lager@example.com',
      cc: 'ressort@example.com',
      replyTo: 'besucher@example.com',
    };
    mockLoadQueuedAttachments.mockResolvedValue(attachments);
    mockSendFormEmail.mockResolvedValue({ success: true });

    await resend(['a'], { queuedHeaders });

    const mail = expect.objectContaining({
      to: 'uster@example.com',
      ...queuedHeaders,
      attachments,
    }) as unknown;
    // the new row keeps them as well, so it can be resent in turn
    expect(mockCreateFormEmailRecord).toHaveBeenCalledWith(expect.anything(), mail, 'submission-1');
    expect(mockSendFormEmail).toHaveBeenCalledWith(
      expect.anything(),
      mail,
      'submission-1',
      'new-row',
    );
  });

  it('sends a mail that still waits in the queue from its own row, not as a second one', async () => {
    mockSendFormEmail.mockResolvedValue({ success: true });

    await resend(['a'], { deliveryStatus: 'queued' });

    expect(mockCreateFormEmailRecord).not.toHaveBeenCalled();
    expect((mockSendFormEmail.mock.calls[0] as unknown[])[3]).toBe('a');
  });

  it('does not send a mail again that is being sent', async () => {
    await expect(resend(['a'], { deliveryStatus: 'pending' })).resolves.toMatchObject({
      status: 409,
      body: { failedCount: 1 },
    });
    expect(mockSendFormEmail).not.toHaveBeenCalled();
  });
});
