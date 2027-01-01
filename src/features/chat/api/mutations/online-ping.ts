import { Prisma } from '@/lib/prisma/client';
import { trpcBaseProcedure } from '@/trpc/init';
import { TRPCError } from '@trpc/server';
import z from 'zod';

const onlinePingSchema = z.object({});

/** Prisma's code for an update whose row does not exist. */
const isMissingRow = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025';

export const onlinePing = trpcBaseProcedure
  .input(onlinePingSchema) // no input needed for this mutation
  .mutation(async ({ ctx }) => {
    const { user, prisma } = ctx;

    if (!user.uuid) {
      throw new TRPCError({
        code: 'UNAUTHORIZED',
        message: 'User not authenticated',
      });
    }

    try {
      await prisma.user.update({
        where: { uuid: user.uuid },
        data: { lastSeen: new Date() },
      });
    } catch (error) {
      // The app signs the person out on a 401, so an overloaded database must not answer with one.
      if (!isMissingRow(error)) throw error;
      throw new TRPCError({
        code: 'UNAUTHORIZED',
        message: 'User not found',
      });
    }
  });
