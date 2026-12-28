import type { ChatCapability, ChatMembershipPermission, ChatStatus } from '@/lib/prisma/enums';
import type { PrismaClientOrTransaction } from '@/types/types';

export const findChatByUuid = async (
  chatId: string,
  prismaClient: PrismaClientOrTransaction,
): Promise<
  {
    chatMemberships: {
      userId: string;
      chatId: string;
      hasDeleted: boolean;
      chatPermission: ChatMembershipPermission;
    }[];
  } & {
    uuid: string;
    name: string;
    lastUpdate: Date;
    createdAt: Date;
    archivedAt: Date | null;
    type: string;
    status: ChatStatus;
    capabilities: ChatCapability[];
  }
> => {
  if (chatId === '') {
    throw new Error('Chat ID is required to find a chat.');
  }

  return prismaClient.chat.findUniqueOrThrow({
    where: { uuid: chatId },
    include: { chatMemberships: true },
  });
};
