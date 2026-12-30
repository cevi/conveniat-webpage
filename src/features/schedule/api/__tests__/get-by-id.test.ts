/**
 * @jest-environment node
 */

const findByID = jest.fn();

jest.mock('payload', () => ({
  getPayload: jest.fn(() => Promise.resolve({ findByID })),
}));
jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('@/utils/is-pre-rendering', () => ({
  forceDynamicOnBuild: (): Promise<boolean> => Promise.resolve(false),
}));
jest.mock('@/utils/get-locale-from-cookies', () => ({ getLocaleFromCookies: jest.fn() }));

import { getById } from '@/features/schedule/api/get-by-id';

describe('getById', () => {
  it('fails when the read fails, rather than calling the block gone', async () => {
    findByID.mockRejectedValue(new Error('connection to the database closed'));

    await expect(getById('entry-1', 'de')).rejects.toThrow('connection to the database closed');
  });

  it('answers null for a block that does not exist', async () => {
    // what Payload does for a missing document, with and without `disableErrors`
    findByID.mockImplementation(({ disableErrors }: { disableErrors?: boolean }) =>
      disableErrors === true ? Promise.resolve(null) : Promise.reject(new Error('Not Found')),
    );

    await expect(getById('entry-1', 'de')).resolves.toBeNull();
  });
});
