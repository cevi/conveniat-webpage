import { USER_RELEVANT_MESSAGE_EVENTS } from '@/lib/chat-shared';
import type { Prisma } from '@/lib/prisma/client';
import type { PrismaClientOrTransaction } from '@/types/types';

/**
 * What a chat list reads of a chat's last message: the sender's name for the preview, the
 * events its ticks read and the newest content version's payload.
 */
const lastMessageInclude = {
  sender: { select: { name: true } },
  messageEvents: {
    where: { type: { in: USER_RELEVANT_MESSAGE_EVENTS } },
    orderBy: { uuid: 'desc' },
  },
  contentVersions: {
    take: 1, // include only the latest content version
    orderBy: { revision: 'desc' },
  },
} satisfies Prisma.MessageInclude;

export type LastMessageRow = Prisma.MessageGetPayload<{ include: typeof lastMessageInclude }>;

/**
 * The last message of each chat, by chat id. A chat without a message is left out.
 *
 * It reads the message whose `seq` the chat's `lastMessageSeq` names: `(chatId, seq)` is unique,
 * so this is exactly one row per chat. A nested `take: 1` include would read every message of
 * every chat and keep one per chat in memory instead, see #2791.
 */
export const findLastMessages = async (
  prisma: PrismaClientOrTransaction,
  chats: { uuid: string; lastMessageSeq: number }[],
): Promise<Map<string, LastMessageRow>> => {
  const lastMessages = await prisma.message.findMany({
    where: { OR: chats.map((chat) => ({ chatId: chat.uuid, seq: chat.lastMessageSeq })) },
    include: lastMessageInclude,
  });
  const byChat = new Map(lastMessages.map((message) => [message.chatId, message]));

  // `lastMessageSeq` only goes up, so it names no row once the newest message is removed from
  // the database, as unpublishing an announcement does. Such a chat ends in the newest message
  // it still holds, read one row per chat.
  const remainingMessages = await Promise.all(
    chats
      .filter((chat) => chat.lastMessageSeq > 0 && !byChat.has(chat.uuid))
      .map((chat) =>
        prisma.message.findFirst({
          where: { chatId: chat.uuid },
          orderBy: { seq: 'desc' },
          include: lastMessageInclude,
        }),
      ),
  );
  for (const message of remainingMessages) {
    if (message !== null) byChat.set(message.chatId, message);
  }
  return byChat;
};
