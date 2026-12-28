import type { PrismaClientOrTransaction } from '@/types/types';

/**
 * Counts one change to a chat that does not hand a message a new position, see
 * `Chat.contentChangeSeq`: an edited, deleted or hidden message, a reaction, a member joining
 * or leaving without a system message. The client's resync compares the counter with the one
 * its chat list holds, and refetches the messages of the chat only when it moved, see #2794.
 *
 * Run it inside the transaction of the change it counts, so the counter never moves for a
 * change that did not commit.
 */
export const bumpChatContentChangeSeq = async (
  prisma: PrismaClientOrTransaction,
  chatId: string,
): Promise<void> => {
  await prisma.chat.update({
    where: { uuid: chatId },
    data: { contentChangeSeq: { increment: 1 } },
  });
};
