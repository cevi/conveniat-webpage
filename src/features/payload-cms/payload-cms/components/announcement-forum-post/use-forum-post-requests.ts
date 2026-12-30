'use client';

import { useChannelApiPath } from '@/features/payload-cms/payload-cms/components/chat-channel/use-channel-api-path';
import type {
  ChosenForumPost,
  ForumPostOption,
} from '@/features/payload-cms/payload-cms/endpoints/announcement-forum-post';
import { useEffect, useState } from 'react';

/** Long enough to type a word without a request for every letter. */
const DELAY_MS = 300;

/** How far a request is, and its answer. */
export type RequestState<T> =
  { status: 'loading' } | { status: 'failed' } | { status: 'done'; data: T };

/**
 * Reads one address below the collection's own API path, again whenever it changes. Without an
 * address it asks for nothing and stays loading.
 */
const useCollectionRequest = <T>(address: string | undefined, delay: number): RequestState<T> => {
  const apiPath = useChannelApiPath();
  // the answer remembers its address, so a changed one reads as loading until it lands
  const [answer, setAnswer] = useState<{ address: string; state: RequestState<T> } | undefined>();

  useEffect(() => {
    if (apiPath === undefined || address === undefined) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`${apiPath}/${address}`, { credentials: 'include', signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) throw new Error(`HTTP ${String(response.status)}`);
          setAnswer({ address, state: { status: 'done', data: (await response.json()) as T } });
        })
        .catch(() => {
          if (!controller.signal.aborted) setAnswer({ address, state: { status: 'failed' } });
        });
    }, delay);
    return (): void => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [apiPath, address, delay]);

  return answer !== undefined && answer.address === address ? answer.state : { status: 'loading' };
};

/** The posts that match the words, or the newest ones for none; undefined asks for nothing. */
export const useForumPostSearch = (
  words: string | undefined,
): RequestState<{ posts: ForumPostOption[] }> =>
  useCollectionRequest(
    words === undefined ? undefined : `forum-posts?${new URLSearchParams({ query: words })}`,
    DELAY_MS,
  );

/** One post, and whether everybody in the channel sees it. */
export const useChosenForumPost = (
  id: string | undefined,
  channel: string,
): RequestState<ChosenForumPost> =>
  useCollectionRequest(
    id === undefined ? undefined : `forum-post?${new URLSearchParams({ id, channel })}`,
    0,
  );
