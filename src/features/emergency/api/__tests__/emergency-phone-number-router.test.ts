import type { Context } from '@/trpc/init';
import { createCallerFactory } from '@/trpc/init';

jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('payload', () => ({ getPayload: jest.fn() }));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));
jest.mock('@/utils/auth', () => ({ auth: jest.fn() }));
jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
jest.mock('@/utils/get-locale-from-cookies', () => ({
  getLocaleFromCookies: jest.fn().mockResolvedValue('de'),
}));
jest.mock('superjson', () => ({
  __esModule: true,
  default: {
    serialize: (value: unknown): { json: unknown } => ({ json: value }),
    deserialize: (value: { json: unknown }): unknown => value.json,
  },
}));

import { emergencyPhoneNumberRouter } from '@/features/emergency/api/emergency-phone-number-router';

/** the stored numbers, by user */
const numbers = new Map<string, string>();
const prisma = {
  user: { upsert: jest.fn().mockResolvedValue({}) },
  emergencyPhoneNumber: {
    findUnique: ({ where }: { where: { userUuid: string } }): Promise<unknown> => {
      const phoneNumber = numbers.get(where.userUuid);
      return Promise.resolve(phoneNumber === undefined ? null : { phoneNumber });
    },
    upsert: ({ create }: { create: { userUuid: string; phoneNumber: string } }): Promise<void> => {
      numbers.set(create.userUuid, create.phoneNumber);
      return Promise.resolve();
    },
    deleteMany: ({ where }: { where: { userUuid: string } }): Promise<void> => {
      numbers.delete(where.userUuid);
      return Promise.resolve();
    },
  },
};

const createCaller = createCallerFactory(emergencyPhoneNumberRouter);
const callerAs = (uuid?: string): ReturnType<typeof createCaller> =>
  createCaller({
    user: uuid === undefined ? undefined : { uuid, name: 'Anna Muster' },
    locale: 'de',
    prisma,
  } as unknown as Context);

describe('emergencyPhoneNumberRouter', () => {
  beforeEach(() => numbers.clear());

  it('refuses a visitor who is not logged in', async () => {
    const refusal = { code: 'UNAUTHORIZED' };
    const visitor = callerAs();
    await expect(visitor.getOwnEmergencyPhoneNumber()).rejects.toMatchObject(refusal);
    await expect(
      visitor.updateOwnEmergencyPhoneNumber({ phoneNumber: '079 555 01 23' }),
    ).rejects.toMatchObject(refusal);
    await expect(visitor.deleteOwnEmergencyPhoneNumber()).rejects.toMatchObject(refusal);
  });

  it('keeps a number for its owner alone, until they delete it', async () => {
    const anna = callerAs('anna');
    await expect(anna.getOwnEmergencyPhoneNumber()).resolves.toEqual({ phoneNumber: null });

    await anna.updateOwnEmergencyPhoneNumber({ phoneNumber: '079 555 01 23' });
    await expect(anna.getOwnEmergencyPhoneNumber()).resolves.toEqual({
      phoneNumber: '+41795550123',
    });
    await expect(callerAs('ben').getOwnEmergencyPhoneNumber()).resolves.toEqual({
      phoneNumber: null,
    });

    await callerAs('ben').deleteOwnEmergencyPhoneNumber();
    expect(numbers.has('anna')).toBe(true);
    await anna.deleteOwnEmergencyPhoneNumber();
    await expect(anna.getOwnEmergencyPhoneNumber()).resolves.toEqual({ phoneNumber: null });
  });

  it('refuses an incomplete number without repeating it in the error', async () => {
    const refusal: unknown = await callerAs('anna')
      .updateOwnEmergencyPhoneNumber({ phoneNumber: '079 555' })
      .catch((error: unknown) => error);

    expect(refusal).toMatchObject({ code: 'BAD_REQUEST' });
    expect(String(refusal)).not.toContain('555');
    expect(numbers.size).toBe(0);
  });
});
