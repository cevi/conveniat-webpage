import type { TrpcQueries } from '@/trpc/client';

/** A chat in one of the user's two cached lists, as far as a push reads it. */
interface ListedChat {
  id: string;
  lastMessage?: { id: string } | undefined;
}

/**
 * Whether the client already holds the message a push announces, in the pages of any cached
 * query for the chat: root messages under the key the chat view reads, thread replies under
 * their parent's. A push that announces a cached message is one the stream already delivered,
 * and refetching for it would throw that work away, see #2792.
 *
 * Every cached query for the chat is scanned rather than the one the open chat view reads,
 * because replies and other pages sit under other keys. A cache restored from IndexedDB after
 * a deploy can hold any shape, so every level is checked before it is read.
 */
export function isPushedMessageCached(
  { trpc, queryClient }: TrpcQueries,
  chatId: string,
  messageId: string,
): boolean {
  const cached = queryClient.getQueriesData(
    trpc.chat.infiniteMessages.infiniteQueryFilter({ chatId }),
  );
  return cached.some(([, data]) => {
    const pages = (data as { pages?: unknown } | undefined)?.pages;
    if (!Array.isArray(pages)) return false;
    return pages.some((page) => {
      const items = (page as { items?: unknown } | undefined)?.items;
      return (
        Array.isArray(items) &&
        items.some((item) => (item as { id?: unknown } | undefined)?.id === messageId)
      );
    });
  });
}

/**
 * Brings the chat a push is about up to date, so the message it announces is there when the
 * chat opens.
 *
 * A push is the fallback for a message the stream did not deliver, not a reason to refetch:
 * when `messageId` names a message {@link isPushedMessageCached} finds, the stream delivered
 * it and nothing is invalidated. Without one, or when the message is missing, the chat's
 * messages and details are refetched, and the chat lists only when their copy of the chat is
 * missing or ends in another message than the pushed one. See #2792.
 *
 * A push is a notification, not a message: its title is the chat's name, its body is
 * "Sender: text", and on the native app the top-level `messageId` is Firebase's. Pass the id
 * from the push's data payload, the one the stream reports too, as `messageId`.
 */
export function refreshChatOfPush(
  queries: TrpcQueries | undefined,
  chatId: string | undefined,
  messageId?: string,
): void {
  if (queries === undefined || typeof chatId !== 'string' || chatId.trim() === '') return;

  const { trpc, queryClient } = queries;
  const cleanChatId = chatId.trim();
  const cleanMessageId =
    typeof messageId === 'string' && messageId.trim() !== '' ? messageId.trim() : undefined;

  if (cleanMessageId !== undefined && isPushedMessageCached(queries, cleanChatId, cleanMessageId)) {
    return;
  }

  void queryClient.invalidateQueries(
    trpc.chat.infiniteMessages.infiniteQueryFilter({ chatId: cleanChatId }),
  );
  void queryClient.invalidateQueries(trpc.chat.chatDetails.queryFilter({ chatId: cleanChatId }));

  // The lists refetch when their copy of the chat is missing or ends in another message than
  // the pushed one, which leaves the push unannounced there. Without a pushed message id to
  // compare with, they refetch as they always did. Read structurally, and from the keys of
  // the two lists `cached-chat-lists` in the chat feature keeps: a shared module may not
  // import a feature.
  const listedChat = [trpc.chat.chats.queryKey({}), trpc.chat.hiddenChats.queryKey({})]
    .flatMap((key) => queryClient.getQueryData<ListedChat[]>(key) ?? [])
    .find((chat) => chat.id === cleanChatId);
  const listsAreCurrent =
    cleanMessageId !== undefined && listedChat?.lastMessage?.id === cleanMessageId;
  if (!listsAreCurrent) {
    queryClient.invalidateQueries(trpc.chat.chats.pathFilter()).catch(console.error);
    queryClient.invalidateQueries(trpc.chat.hiddenChats.pathFilter()).catch(console.error);
  }
}
