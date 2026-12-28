import { isUnderChat } from '@/features/chat/context/chat-id-context';
import { invalidateChatLists, removeCachedChat } from '@/features/chat/utils/cached-chat-lists';
import { useTRPC } from '@/trpc/client';
import { useRouter } from 'next/navigation';

import type { RouterInputs, RouterOutputs, TrpcError } from '@/trpc/client';
import type { UseMutationResult } from '@tanstack/react-query';
import { useMutation, useQueryClient } from '@tanstack/react-query';

/**
 * Leaves a group chat, and returns to the chat overview if the chat is open. Not optimistic:
 * leaving cannot be undone by the user, so the chat stays until the server has confirmed it.
 */
export const useLeaveChatMutation = (): UseMutationResult<
  RouterOutputs['chat']['leaveChat'],
  TrpcError,
  RouterInputs['chat']['leaveChat']
> => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const router = useRouter();

  return useMutation(
    trpc.chat.leaveChat.mutationOptions({
      onSuccess: (_, { chatUuid }) => {
        // from the list on a desktop, another chat may be open beside it and stays
        if (isUnderChat(globalThis.location.pathname, chatUuid)) router.push('/app/chat');
        removeCachedChat({ trpc, queryClient }, chatUuid);
        invalidateChatLists({ trpc, queryClient });
        queryClient
          .invalidateQueries(trpc.chat.chatDetails.queryFilter({ chatId: chatUuid }))
          .catch(console.error);
      },
    }),
  );
};
