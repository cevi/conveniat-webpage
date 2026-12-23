import { callerPermissionOf } from '@/features/chat/utils/chat-summary';
import { ChatMembershipPermission, ChatType } from '@/lib/prisma/enums';
import { useTRPC } from '@/trpc/client';

import { useQueryClient } from '@tanstack/react-query';

/**
 * Checks if the user can archive a chat.
 * @returns An object containing the chatId if archiving is allowed.
 */
export const useUserCanArchiveChat = (chatId: string): boolean => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const chatData = queryClient.getQueryData(trpc.chat.chatDetails.queryKey({ chatId: chatId }));
  if (!chatData) return false;

  if (chatData.type === ChatType.ANNOUNCEMENT) return false;

  if (chatData.type === ChatType.EMERGENCY) return true;

  // removing an archived chat from the own view is up to every member
  if (chatData.archivedAt && new Date(chatData.archivedAt) <= new Date()) return true;

  // check permission of user
  // TODO: unify with can-user-archive-chat.ts in src/features/chat/api/checks

  const currentUser = queryClient.getQueryData(trpc.chat.user.queryKey({}));

  if (!currentUser) return false;

  const permissionsWhichAllowArchiving: ChatMembershipPermission[] = [
    ChatMembershipPermission.OWNER,
    ChatMembershipPermission.ADMIN,
  ];

  const currentUserPermission = callerPermissionOf(chatData, currentUser);

  if (!currentUserPermission) return false;

  if (permissionsWhichAllowArchiving.includes(currentUserPermission)) {
    return true;
  }

  return false;
};
