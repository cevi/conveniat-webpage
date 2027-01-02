import { enabledLocales } from '@/features/payload-cms/payload-cms/locales';
import { createTRPCRouter, trpcBaseProcedure } from '@/trpc/init';
import { ensureUserExistsMiddleware } from '@/trpc/middleware/ensure-user-exists';
import { z } from 'zod';

/** The language of the calling user's account, which their pushes are written in. */
export const languageRouter = createTRPCRouter({
  /**
   * Stores the language of the app. One the user picked replaces the stored one; one their
   * device merely shows is stored only while the account has none, so a second phone in another
   * language does not undo a choice.
   */
  updateLanguage: trpcBaseProcedure
    .input(z.object({ locale: z.enum(enabledLocales), isChosen: z.boolean() }))
    .use(ensureUserExistsMiddleware)
    .mutation(async ({ ctx, input }): Promise<void> => {
      await ctx.prisma.user.updateMany({
        where: { uuid: ctx.user.uuid, ...(input.isChosen ? {} : { locale: null }) },
        data: { locale: input.locale },
      });
    }),
});
