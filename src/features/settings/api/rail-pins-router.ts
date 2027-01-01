import { canReadAlerts } from '@/lib/chat-admin-access';
import { Prisma } from '@/lib/prisma/client';
import type { RailPinId } from '@/lib/rail-pins';
import {
  defaultRailPinsFor,
  isDefaultRailPins,
  knownRailPins,
  RAIL_PIN_IDS,
} from '@/lib/rail-pins';
import { createTRPCRouter, trpcBaseProcedure } from '@/trpc/init';
import { ensureUserExistsMiddleware } from '@/trpc/middleware/ensure-user-exists';
import { z } from 'zod';

/** null is the default pins, which the client fills in itself */
interface RailPins {
  pins: RailPinId[] | null;
}

export const railPinsRouter = createTRPCRouter({
  /** The pages the user pinned to the rail of the desktop app, on every computer. */
  getRailPins: trpcBaseProcedure.query(async ({ ctx }): Promise<RailPins> => {
    const stored = await ctx.prisma.user.findUnique({
      where: { uuid: ctx.user.uuid },
      select: { railPins: true },
    });
    return { pins: knownRailPins(stored?.railPins) ?? null };
  }),

  /**
   * Stores the pages the user pinned. Ids this release does not know are dropped rather than
   * refused, so an app still running an older bundle can save; a choice equal to the user's
   * default is stored as none, so it follows the default when the user's roles change.
   */
  updateRailPins: trpcBaseProcedure
    .input(z.object({ pins: z.array(z.string().max(32)).max(RAIL_PIN_IDS.length * 2) }))
    .use(ensureUserExistsMiddleware)
    .mutation(async ({ ctx, input }): Promise<RailPins> => {
      const pins = knownRailPins(input.pins) ?? [];
      const isDefault = isDefaultRailPins(pins, defaultRailPinsFor(canReadAlerts(ctx.user)));
      await ctx.prisma.user.update({
        where: { uuid: ctx.user.uuid },
        data: { railPins: isDefault ? Prisma.DbNull : pins },
      });
      return { pins: isDefault ? null : pins };
    }),
});
