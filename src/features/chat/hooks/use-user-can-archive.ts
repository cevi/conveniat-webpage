import { useChatDetail } from '@/features/chat/hooks/use-chats';
import { canCloseChatForEveryone } from '@/lib/chat-action-permissions';
import { isChatArchived } from '@/lib/chat-shared';
import { useTRPC } from '@/trpc/client';

import { useQuery } from '@tanstack/react-query';

/** Whether the user may close the chat for everyone, by the rule `archiveChat` decides with. */
export const useUserCanArchiveChat = (chatId: string): boolean => {
  const trpc = useTRPC();
  const { data: chatDetails } = useChatDetail(chatId);
  const { data: currentUser } = useQuery(trpc.chat.user.queryOptions({}));

  const membership = chatDetails?.participants.find(({ id }) => id === currentUser);
  if (chatDetails === undefined || membership === undefined) return false;
  return canCloseChatForEveryone({
    chatType: chatDetails.type,
    status: chatDetails.status,
    isArchived: isChatArchived(chatDetails),
    userChatPermission: membership.chatPermission,
  });
};
