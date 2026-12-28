import type { PushSwitch } from '@/lib/push-switches';
import { PUSH_SWITCH_COLUMN, PUSH_SWITCHES } from '@/lib/push-switches';
import { createTRPCRouter, trpcBaseProcedure } from '@/trpc/init';
import { ensureUserExistsMiddleware } from '@/trpc/middleware/ensure-user-exists';
import { z } from 'zod';

type PushSwitches = Record<PushSwitch, boolean>;

const SWITCH_COLUMNS = {
  pushAnnouncements: true,
  pushChats: true,
  pushForum: true,
  pushReminders: true,
} as const satisfies Record<(typeof PUSH_SWITCH_COLUMN)[PushSwitch], true>;

type StoredSwitches = Record<keyof typeof SWITCH_COLUMNS, boolean>;

/** Every switch as stored; all of them are on for a person without a row. */
const switchesOf = (stored: StoredSwitches | null): PushSwitches => ({
  announcements: stored?.pushAnnouncements ?? true,
  chats: stored?.pushChats ?? true,
  forum: stored?.pushForum ?? true,
  reminders: stored?.pushReminders ?? true,
});

/**
 * Which pushes the calling user gets, on all their devices. What has to arrive, like an
 * emergency, has no switch here, see `PushOffSwitch`.
 */
export const pushSwitchesRouter = createTRPCRouter({
  getPushSwitches: trpcBaseProcedure.query(async ({ ctx }): Promise<PushSwitches> => {
    const stored = await ctx.prisma.user.findUnique({
      where: { uuid: ctx.user.uuid },
      select: SWITCH_COLUMNS,
    });
    return switchesOf(stored);
  }),

  /** Turns one switch on or off. One at a time, so two devices do not undo each other's change. */
  updatePushSwitch: trpcBaseProcedure
    .input(z.object({ name: z.enum(PUSH_SWITCHES), enabled: z.boolean() }))
    .use(ensureUserExistsMiddleware)
    .mutation(async ({ ctx, input }): Promise<PushSwitches> => {
      const stored = await ctx.prisma.user.update({
        where: { uuid: ctx.user.uuid },
        data: { [PUSH_SWITCH_COLUMN[input.name]]: input.enabled },
        select: SWITCH_COLUMNS,
      });
      return switchesOf(stored);
    }),
});
