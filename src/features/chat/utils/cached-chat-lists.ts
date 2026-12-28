import type { ChatWithMessagePreview } from '@/features/chat/types/api-dto-types';
import type { TrpcQueries } from '@/trpc/client';

/**
 * A user's chats sit in two cached lists: those they see, and those they hid. These read and
 * change both, so a chat behaves the same wherever it is. Neither is ever created here: a list
 * that was not loaded yet would otherwise look complete with one chat in it.
 */

type ChatPatch = (chat: ChatWithMessagePreview) => ChatWithMessagePreview;

/** The cached entry of a chat, from the user's list or from the chats they hid. */
export const findCachedChat = (
  { trpc, queryClient }: TrpcQueries,
  matches: (chat: ChatWithMessagePreview) => boolean,
): { chat: ChatWithMessagePreview; isHidden: boolean } | undefined => {
  const visible = queryClient.getQueryData(trpc.chat.chats.queryKey({}))?.find((c) => matches(c));
  if (visible !== undefined) return { chat: visible, isHidden: false };
  const hidden = queryClient
    .getQueryData(trpc.chat.hiddenChats.queryKey({}))
    ?.find((c) => matches(c));
  return hidden === undefined ? undefined : { chat: hidden, isHidden: true };
};

/** Changes a chat in whichever list holds it; the other keeps its age, so it still refetches. */
export const patchCachedChat = (
  { trpc, queryClient }: TrpcQueries,
  chatId: string,
  patch: ChatPatch,
): void => {
  for (const queryKey of [trpc.chat.chats.queryKey({}), trpc.chat.hiddenChats.queryKey({})]) {
    const chats = queryClient.getQueryData<ChatWithMessagePreview[]>(queryKey);
    if (chats?.some((chat) => chat.id === chatId) !== true) continue;
    queryClient.setQueryData<ChatWithMessagePreview[]>(
      queryKey,
      chats.map((chat) => (chat.id === chatId ? patch(chat) : chat)),
    );
  }
};

/** Takes a chat out of both lists, because the user is no longer in it. */
export const removeCachedChat = ({ trpc, queryClient }: TrpcQueries, chatId: string): void => {
  for (const queryKey of [trpc.chat.chats.queryKey({}), trpc.chat.hiddenChats.queryKey({})]) {
    queryClient.setQueryData<ChatWithMessagePreview[]>(queryKey, (chats) =>
      chats?.filter((chat) => chat.id !== chatId),
    );
  }
};

/** Stops both lists from loading, so an answer on its way cannot undo an optimistic change. */
export const cancelChatLists = async ({ trpc, queryClient }: TrpcQueries): Promise<void> => {
  await Promise.all([
    queryClient.cancelQueries(trpc.chat.chats.pathFilter()),
    queryClient.cancelQueries(trpc.chat.hiddenChats.pathFilter()),
  ]);
};

/** Has both lists fetched again. */
export const invalidateChatLists = ({ trpc, queryClient }: TrpcQueries): void => {
  queryClient.invalidateQueries(trpc.chat.chats.pathFilter()).catch(console.error);
  queryClient.invalidateQueries(trpc.chat.hiddenChats.pathFilter()).catch(console.error);
};
