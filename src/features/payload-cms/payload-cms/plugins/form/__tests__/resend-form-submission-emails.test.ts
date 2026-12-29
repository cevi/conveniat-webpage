jest.mock('@/features/payload-cms/payload-cms/access-rules/roles', () => ({
  hasAccessToThis: (): boolean => true,
  Roles: { FullAdmin: 'full-admin', WebCoreTeam: 'web-core-team' },
}));
const mockSendEmailByHand = jest.fn();
jest.mock('@/features/payload-cms/payload-cms/utils/email-outbox', () => ({
  sendEmailByHand: (...args: unknown[]): unknown => mockSendEmailByHand(...args),
}));

import { resendFormSubmissionEmailsHandler } from '@/features/payload-cms/payload-cms/plugins/form/endpoints/resend-form-submission-emails';
import type { PayloadRequest } from 'payload';

const resend = async (ids: string[]): Promise<{ status: number; body: unknown }> => {
  const response = await resendFormSubmissionEmailsHandler({
    routeParams: { id: 'submission-1' },
    json: () => Promise.resolve({ outgoingEmailIds: ids }),
    payload: {
      find: () =>
        Promise.resolve({
          docs: ids.map((id) => ({ id, to: 'uster@example.com', subject: 'Bestätigung' })),
        }),
      logger: { error: jest.fn() },
    },
  } as unknown as PayloadRequest);
  return { status: response.status, body: await response.json() };
};

describe('resending the mails of a form submission', () => {
  it('says how many were sent, how many wait in the queue and how many failed', async () => {
    mockSendEmailByHand
      .mockResolvedValueOnce({ success: true })
      .mockResolvedValueOnce({ success: false, rateLimited: true, queued: true })
      .mockResolvedValueOnce({ success: false, error: '550' });

    await expect(resend(['a', 'b', 'c'])).resolves.toEqual({
      status: 200,
      body: { sentCount: 1, queuedCount: 1, failedCount: 1 },
    });
  });

  it('does not answer ok when no mail was sent', async () => {
    mockSendEmailByHand.mockResolvedValueOnce({ success: false, error: '550' });

    await expect(resend(['a'])).resolves.toMatchObject({ status: 409 });
  });
});
