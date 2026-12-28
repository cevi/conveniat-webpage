import { getChatClosedMessagePayload } from '@/features/chat/api/utils/system-message-helpers';
import type { Message } from '@/lib/prisma/client';
import { MessageEventType, MessageType } from '@/lib/prisma/enums';
import type { PrismaClientOrTransaction } from '@/types/types';

export interface ArchivedChat {
  archivedAt: Date;
  systemMessage: Pick<Message, 'uuid' | 'createdAt'>;
  payload: ReturnType<typeof getChatClosedMessagePayload>;
}

/**
 * Archives a chat, which closes it for every member, and says so in it.
 *
 * @returns what was written, or undefined when somebody else archived the chat since it was read
 */
export const markChatAsArchived = async (
  chat: { uuid: string; archivedAt: Date | null },
  actorName: string,
  prismaClient: PrismaClientOrTransaction,
): Promise<ArchivedChat | undefined> => {
  if (chat.uuid === '') {
    throw new Error('Chat UUID is required to archive a chat.');
  }

  const archivedAt = new Date();
  // only as it was read, so two admins closing it at once leave one message, not two
  const { count } = await prismaClient.chat.updateMany({
    where: { uuid: chat.uuid, archivedAt: chat.archivedAt },
    data: { archivedAt, lastUpdate: archivedAt },
  });
  if (count === 0) return undefined;

  const payload = getChatClosedMessagePayload(actorName);
  const systemMessage = await prismaClient.message.create({
    data: {
      chatId: chat.uuid,
      type: MessageType.SYSTEM_MSG,
      contentVersions: { create: [{ payload }] },
      messageEvents: {
        create: [{ type: MessageEventType.CREATED }, { type: MessageEventType.STORED }],
      },
    },
  });
  return { archivedAt, systemMessage, payload };
};
