import type { Context } from '@/trpc/init';
import { createCallerFactory, createTRPCRouter } from '@/trpc/init';

jest.mock('@/utils/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));
jest.mock('@/lib/prisma/client', () => ({
  Prisma: {
    PrismaClientKnownRequestError: class extends Error {
      constructor(
        message: string,
        readonly code: string,
      ) {
        super(message);
      }
    },
  },
}));
jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
jest.mock('@/utils/get-locale-from-cookies', () => ({
  getLocaleFromCookies: jest.fn().mockResolvedValue('de'),
}));
// Only the wire transformer; a direct caller never serializes anything.
jest.mock('superjson', () => ({
  __esModule: true,
  default: {
    serialize: (value: unknown): { json: unknown } => ({ json: value }),
    deserialize: (value: { json: unknown }): unknown => value.json,
  },
}));

import { onlinePing } from '@/features/chat/api/mutations/online-ping';
import { Prisma } from '@/lib/prisma/client';

const KnownRequestError = Prisma.PrismaClientKnownRequestError as unknown as new (
  message: string,
  code: string,
) => Error;

const updateUser = jest.fn();

const ping = (): Promise<void> =>
  createCallerFactory(createTRPCRouter({ onlinePing }))({
    user: { uuid: 'anna', name: 'Anna Beispiel', group_ids: [] },
    locale: 'de',
    prisma: { user: { update: updateUser } },
  } as unknown as Context).onlinePing({});

describe('onlinePing', () => {
  it('answers 401 to a person without a row in Postgres', async () => {
    updateUser.mockRejectedValue(new KnownRequestError('No record was found', 'P2025'));

    await expect(ping()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });

  // a 401 would sign the person out, see `fetchWithAuthRedirect`
  it.each([
    ['a full connection pool', new Error('timeout exceeded when trying to connect')],
    ['an unreachable database', new KnownRequestError("Can't reach database server", 'P1001')],
    ['a timed out query', new KnownRequestError('Operation has timed out', 'P1008')],
  ])('answers a server error for %s', async (_case, error) => {
    updateUser.mockRejectedValue(error);

    await expect(ping()).rejects.toMatchObject({ code: 'INTERNAL_SERVER_ERROR' });
  });
});
