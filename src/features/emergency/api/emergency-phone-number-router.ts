import { createTRPCRouter, trpcBaseProcedure } from '@/trpc/init';
import { ensureUserExistsMiddleware } from '@/trpc/middleware/ensure-user-exists';
import { toInternationalPhoneNumber } from '@/utils/international-phone-number';
import { z } from 'zod';

/** null is no number; TanStack Query takes no `undefined` as an answer */
interface OwnEmergencyPhoneNumber {
  phoneNumber: string | null;
}

/**
 * The mobile number a person leaves for emergencies, for its owner alone. Whoever handles the
 * emergency alerts reads it with the alert, see `admin.getAlertReporter`; nobody else does.
 */
export const emergencyPhoneNumberRouter = createTRPCRouter({
  getOwnEmergencyPhoneNumber: trpcBaseProcedure.query(
    async ({ ctx }): Promise<OwnEmergencyPhoneNumber> => {
      const stored = await ctx.prisma.emergencyPhoneNumber.findUnique({
        where: { userUuid: ctx.user.uuid },
        select: { phoneNumber: true },
      });
      return { phoneNumber: stored?.phoneNumber ?? null };
    },
  ),

  updateOwnEmergencyPhoneNumber: trpcBaseProcedure
    .input(
      z.object({
        phoneNumber: z
          .string()
          .max(40)
          .transform((value, context) => {
            const phoneNumber = toInternationalPhoneNumber(value);
            if (phoneNumber !== undefined) return phoneNumber;
            // the form checks the same before it sends, and an error must not repeat the number
            context.addIssue({ code: 'custom', message: 'Not a complete phone number' });
            return z.NEVER;
          }),
      }),
    )
    .use(ensureUserExistsMiddleware)
    .mutation(async ({ ctx, input }): Promise<OwnEmergencyPhoneNumber> => {
      const { phoneNumber } = input;
      await ctx.prisma.emergencyPhoneNumber.upsert({
        where: { userUuid: ctx.user.uuid },
        create: { userUuid: ctx.user.uuid, phoneNumber },
        update: { phoneNumber },
      });
      return { phoneNumber };
    }),

  deleteOwnEmergencyPhoneNumber: trpcBaseProcedure.mutation(
    async ({ ctx }): Promise<OwnEmergencyPhoneNumber> => {
      await ctx.prisma.emergencyPhoneNumber.deleteMany({ where: { userUuid: ctx.user.uuid } });
      return { phoneNumber: null };
    },
  ),
});
