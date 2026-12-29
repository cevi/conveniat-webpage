jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
jest.mock('@/lib/db/redis', () => ({ redis: {} }));
jest.mock('@/features/payload-cms/payload-cms/access-rules/roles', () => ({
  canAccessBilling: (): boolean => true,
}));
const mockSendBills = jest.fn();
jest.mock('@/features/billing/services/email-service', () => ({
  sendBills: (...args: unknown[]): unknown => mockSendBills(...args),
}));

import { billingSendSingleHandler } from '@/features/billing/api/bill-admin-api';
import type { PayloadRequest } from 'payload';

const send = async (
  summary: Record<string, unknown>,
): Promise<{ status: number; body: unknown }> => {
  mockSendBills.mockResolvedValueOnce({ sentCount: 0, failedCount: 0, errors: [], ...summary });
  const response = await billingSendSingleHandler({
    json: () => Promise.resolve({ participantId: 'p1' }),
    payload: { logger: { error: jest.fn() } },
  } as unknown as PayloadRequest);
  return { status: response.status, body: await response.json() };
};

describe('sending one bill by hand', () => {
  // The audit log records an action as failed when the answer is not ok.
  it('does not answer ok when the bill was not sent', async () => {
    const { status, body } = await send({ failedCount: 1, errors: ['nicht versendet'] });

    expect(status).toBe(409);
    expect(body).toMatchObject({ error: 'nicht versendet' });
  });

  it.each([
    ['waits in the queue', { queuedCount: 1 }],
    ['left, but the Cevi.DB could not be told', { sentCount: 1, errors: ['Cookie'] }],
  ])('answers ok when the bill %s', async (_case, summary) => {
    await expect(send(summary)).resolves.toMatchObject({ status: 200, body: { success: true } });
  });
});
