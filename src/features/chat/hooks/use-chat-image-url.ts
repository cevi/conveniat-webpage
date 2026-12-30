import { useChatId } from '@/features/chat/context/chat-id-context';
import { useTRPC } from '@/trpc/client';

import { useQuery } from '@tanstack/react-query';

/** Prefix of the keys the chat image upload writes into the S3 bucket. */
const S3_KEY_PREFIX = 'chat-images/';

/**
 * The address to load a chat image from. An upload lives in a private bucket under its S3 key and
 * needs a pre-signed URL; an image of an announcement comes from the CMS under a public one.
 *
 * @param url - an S3 key, a URL that renders as is, or undefined without an image
 * @returns the address, missing while it is being signed
 */
export const useChatImageUrl = (
  url: string | undefined,
): { displayUrl: string | undefined; isLoading: boolean } => {
  const trpc = useTRPC();
  const chatId = useChatId();
  const isS3Key = url?.startsWith(S3_KEY_PREFIX) === true;

  const { data, isLoading } = useQuery(
    trpc.chat.getDownloadUrl.queryOptions(
      { chatId, key: url ?? '' },
      // The URL is signed for an hour. Signing it again sooner changes the URL, and the browser
      // then downloads the same image a second time.
      { enabled: isS3Key, staleTime: 1000 * 60 * 50 },
    ),
  );
  return isS3Key ? { displayUrl: data?.url, isLoading } : { displayUrl: url, isLoading: false };
};
