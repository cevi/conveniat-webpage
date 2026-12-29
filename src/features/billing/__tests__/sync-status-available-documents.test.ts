const mockHasAdminOrWebAccess = jest.fn();
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { FEATURE_ENABLE_REGISTRATION_MANAGEMENT: true },
}));
jest.mock('@/lib/db/redis', () => ({ redis: {} }));
jest.mock('@/features/payload-cms/payload-cms/access-rules/roles', () => ({
  canAccessBilling: (): boolean => true,
  hasAdminOrWebAccess: (...args: unknown[]): unknown => mockHasAdminOrWebAccess(...args),
}));

import { billingSyncStatusHandler } from '@/features/billing/api/bill-admin-api';
import type { PayloadRequest } from 'payload';

const getAvailableDocuments = async (): Promise<string[]> => {
  const response = await billingSyncStatusHandler({
    url: 'http://localhost:3000/api/confidential/billing/sync-status',
    payload: {
      find: jest.fn().mockResolvedValue({ docs: [] }),
      count: jest.fn().mockResolvedValue({ totalDocs: 0 }),
      logger: { error: jest.fn() },
    },
  } as unknown as PayloadRequest);
  const body = (await response.json()) as { capabilities: { availableDocuments: string[] } };
  return body.capabilities.availableDocuments;
};

describe('the settings pages the billing toolbar may link to', () => {
  it('leaves out the Cevi.DB session for the billing team, which may not open it', async () => {
    mockHasAdminOrWebAccess.mockReturnValue(false);
    await expect(getAvailableDocuments()).resolves.toEqual(['billSettings', 'hoefe']);
  });

  it('names the Cevi.DB session for whoever may open it', async () => {
    mockHasAdminOrWebAccess.mockReturnValue(true);
    await expect(getAvailableDocuments()).resolves.toContain('registrationManagement');
  });
});
