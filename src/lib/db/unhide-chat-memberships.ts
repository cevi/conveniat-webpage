import { isHelpChatType } from '@/lib/chat-action-permissions';
import { chatPubSub } from '@/lib/db/chat-pubsub';
import type { Prisma } from '@/lib/prisma/client';
import type { ChatType } from '@/lib/prisma/enums';
import type { PrismaClientOrTransaction } from '@/types/types';
import { createLogger } from '@/utils/server-logger';

const logger = createLogger('chat:mutations');

/** `ctx.afterTransactionCommit`; left out by a caller that runs outside a transaction. */
type AfterCommit = ((callback: () => void) => void) | undefined;

/**
 * Puts a hidden chat back into the list of every membership `where` matches, and tells their
 * devices to refetch it. The event goes to their personal channel: a stream does not listen to
 * a chat that was missing from its list.
 */
const unhide = async ({
  prisma,
  chatId,
  where,
  actorId,
  afterCommit,
}: {
  prisma: PrismaClientOrTransaction;
  chatId: string;
  where: Prisma.ChatMembershipWhereInput;
  actorId: string;
  afterCommit: AfterCommit;
}): Promise<string[]> => {
  const returned = await prisma.chatMembership.updateManyAndReturn({
    where: { ...where, chatId, hasDeleted: true },
    data: { hasDeleted: false },
    select: { userId: true },
  });
  const userIds = returned.map((membership) => membership.userId);
  if (userIds.length === 0) return [];

  const announce = (): void => {
    for (const userId of userIds) {
      chatPubSub
        .publish(userId, { type: 'new_chat', chatId, senderId: actorId })
        .catch((error: unknown) => {
          logger.error('Failed to publish the return of a hidden chat', {
            error,
            'chat.id': chatId,
            'user.id': userId,
          });
        });
    }
  };
  if (afterCommit === undefined) announce();
  else afterCommit(announce);
  return userIds;
};

/**
 * Brings a chat back to those who hid it, because somebody wrote in it. Who muted it as well
 * asked for quiet, so for them it stays hidden, except in a help chat. The sender always gets
 * it back: they are using it.
 *
 * @returns the people it came back to
 */
export const unhideMembershipsOnNewMessage = async ({
  prisma,
  chatId,
  chatType,
  senderId,
  afterCommit,
}: {
  prisma: PrismaClientOrTransaction;
  chatId: string;
  chatType: ChatType;
  senderId: string;
  afterCommit?: AfterCommit;
}): Promise<string[]> =>
  unhide({
    prisma,
    chatId,
    where: isHelpChatType(chatType) ? {} : { OR: [{ userId: senderId }, { mutedAt: null }] },
    actorId: senderId,
    afterCommit,
  });

/** Brings a chat back to one person who hid it, because they opened it again or were re-added. */
export const unhideMembershipForUser = async ({
  prisma,
  chatId,
  userId,
  actorId,
  afterCommit,
}: {
  prisma: PrismaClientOrTransaction;
  chatId: string;
  userId: string;
  actorId: string;
  afterCommit?: AfterCommit;
}): Promise<void> => {
  await unhide({ prisma, chatId, where: { userId }, actorId, afterCommit });
};

/** Brings a chat back to everyone who hid it, muted or not, because it was reopened. */
export const unhideAllMemberships = async ({
  prisma,
  chatId,
  actorId,
  afterCommit,
}: {
  prisma: PrismaClientOrTransaction;
  chatId: string;
  actorId: string;
  afterCommit?: AfterCommit;
}): Promise<void> => {
  await unhide({ prisma, chatId, where: {}, actorId, afterCommit });
};
