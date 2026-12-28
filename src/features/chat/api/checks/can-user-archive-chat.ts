import { canCloseChatForEveryone } from '@/lib/chat-action-permissions';
import { isChatArchived } from '@/lib/chat-shared';
import type { ChatMembershipPermission, ChatStatus } from '@/lib/prisma/enums';
import type { HitobitoNextAuthUser } from '@/types/hitobito-next-auth-user';

/**
 * Whether the user may close the chat for everyone: a member whom `canCloseChatForEveryone`
 * allows it. Hiding a chat from one's own list is a separate right, see `hideChat`.
 */
export const canUserArchiveChat = (
  user: HitobitoNextAuthUser,
  chat: {
    type: string;
    status: ChatStatus;
    archivedAt: Date | null;
    chatMemberships: { userId: string; chatPermission: ChatMembershipPermission }[];
  },
): boolean => {
  const membership = chat.chatMemberships.find((m) => m.userId === user.uuid);
  if (membership === undefined) return false;

  return canCloseChatForEveryone({
    chatType: chat.type,
    status: chat.status,
    isArchived: isChatArchived(chat),
    userChatPermission: membership.chatPermission,
  });
};
