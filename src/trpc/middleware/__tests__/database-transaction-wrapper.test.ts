import type { Context } from '@/trpc/init';
import { createCallerFactory, createTRPCRouter, trpcBaseProcedure } from '@/trpc/init';

jest.mock('@/utils/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));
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

import { UserFacingTRPCError } from '@/trpc/error-formatter';
import { databaseTransactionWrapper } from '@/trpc/middleware/database-transaction-wrapper';

/** What is committed. */
let stored: string[] = [];
const announce = jest.fn<void, [string[]]>();

/** Like Prisma: the writes count once the callback resolves, and are gone when it throws. */
const prisma = {
  $transaction: async <T>(callback: (tx: unknown) => Promise<T>): Promise<T> => {
    const written: string[] = [];
    const result = await callback({
      message: {
        create: (text: string): Promise<void> => {
          written.push(text);
          return Promise.resolve();
        },
      },
    });
    stored.push(...written);
    return result;
  },
};

const refusal = new UserFacingTRPCError({
  code: 'CONFLICT',
  reason: 'workshopFull',
  params: { max: 12 },
  message: 'This workshop is full.',
});

interface WriteMessage {
  message: { create: (text: string) => Promise<void> };
}

const caller = createCallerFactory(
  createTRPCRouter({
    send: trpcBaseProcedure.use(databaseTransactionWrapper).mutation(async ({ ctx }) => {
      ctx.afterTransactionCommit(() => announce([...stored]));
      await (ctx.prisma as unknown as WriteMessage).message.create('Hoi zäme');
      return 'sent';
    }),
    failHalfway: trpcBaseProcedure.use(databaseTransactionWrapper).mutation(async ({ ctx }) => {
      ctx.afterTransactionCommit(() => announce([...stored]));
      await (ctx.prisma as unknown as WriteMessage).message.create('Hoi zäme');
      throw refusal;
    }),
  }),
)({
  user: { uuid: 'anna', group_ids: [], name: 'Anna', email: 'anna@example.test' },
  prisma,
  locale: 'de',
} as unknown as Context);

beforeEach(() => {
  stored = [];
  announce.mockClear();
});

describe('a procedure in a transaction', () => {
  it('keeps what it wrote, and announces it only once it is stored', async () => {
    await expect(caller.send()).resolves.toBe('sent');

    expect(stored).toEqual(['Hoi zäme']);
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith(['Hoi zäme']);
  });

  it('leaves nothing behind when it fails after a write, and announces nothing', async () => {
    await expect(caller.failHalfway()).rejects.toBeDefined();

    expect(stored).toEqual([]);
    expect(announce).not.toHaveBeenCalled();
  });

  it('fails with the error it threw, so the client still translates the reason', async () => {
    await expect(caller.failHalfway()).rejects.toBe(refusal);
  });
});
