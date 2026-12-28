import { useChatDetail } from '@/features/chat/hooks/use-chats';
import { callerPermissionOf } from '@/features/chat/utils/chat-summary';
import { canCloseChatForEveryone } from '@/lib/chat-action-permissions';
import { isChatArchived } from '@/lib/chat-shared';
import { useTRPC } from '@/trpc/client';

import { useQuery } from '@tanstack/react-query';

/** Whether the user may close the chat for everyone, by the rule `archiveChat` decides with. */
export const useUserCanArchiveChat = (chatId: string): boolean => {
  const trpc = useTRPC();
  const { data: chatDetails } = useChatDetail(chatId);
  const { data: currentUser } = useQuery(trpc.chat.user.queryOptions({}));

  // reads a member list a cache persisted before the summary replaced it, see #2796
  const userChatPermission = callerPermissionOf(chatDetails, currentUser);
  if (chatDetails === undefined || userChatPermission === undefined) return false;
  return canCloseChatForEveryone({
    chatType: chatDetails.type,
    status: chatDetails.status,
    isArchived: isChatArchived(chatDetails),
    userChatPermission,
  });
};
