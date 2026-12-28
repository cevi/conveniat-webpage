import { chatError } from '@/features/chat/api/chat-errors';
import {
  findOwnChatMembership,
  updateOwnChatMembership,
} from '@/features/chat/api/database-interactions/update-own-chat-membership';
import { isHelpChatType } from '@/lib/chat-action-permissions';
import { trpcBaseProcedure } from '@/trpc/init';
import { z } from 'zod';

/**
 * Mutes a chat for the caller, or unmutes it: a muted chat sends them no push, see
 * `sendNotification`. An emergency or support chat cannot be muted: somebody there waits for help.
 */
export const muteChat = trpcBaseProcedure
  .input(z.object({ chatId: z.uuid(), muted: z.boolean() }))
  .mutation(async ({ input, ctx }): Promise<{ success: true }> => {
    const { user, prisma } = ctx;
    const membership = await findOwnChatMembership(prisma, user.uuid, input.chatId);

    if (input.muted && isHelpChatType(membership.chat.type)) {
      throw chatError('BAD_REQUEST', 'cannotMuteHelpChat');
    }

    if (input.muted === (membership.mutedAt !== null)) return { success: true };

    await updateOwnChatMembership(prisma, user.uuid, input.chatId, {
      mutedAt: input.muted ? new Date() : null,
    });
    return { success: true };
  });
