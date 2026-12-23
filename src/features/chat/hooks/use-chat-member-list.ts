'use client';
import type { ChatMember } from '@/features/chat/api/types';
import { CHAT_MEMBER_PAGE_SIZE } from '@/features/chat/constants';
import { useTRPC } from '@/trpc/client';
import { useInfiniteQuery } from '@tanstack/react-query';
import type React from 'react';
import { useEffect, useMemo, useRef } from 'react';

/**
 * The members of a chat, a page at a time, for the details screen's list: a Quartier chat has
 * some 500 of them, and the list shows as many as the reader has scrolled to, see #2796.
 *
 * `enabled` gates the query; an announcement or a forum topic shows no member list at all.
 */
export const useChatMemberList = (
  chatId: string,
  enabled: boolean,
): {
  members: ChatMember[];
  /** the sentinel at the bottom of the list the reader observes to load the next page */
  sentinelReference: React.RefObject<HTMLDivElement | null>;
} => {
  const trpc = useTRPC();
  const {
    data: infiniteData,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery(
    trpc.chat.getChatMemberList.infiniteQueryOptions(
      { chatId, limit: CHAT_MEMBER_PAGE_SIZE },
      {
        getNextPageParam: (lastPage): string | undefined => lastPage.nextCursor ?? undefined,
        enabled: chatId !== '' && enabled,
        staleTime: 1000 * 60 * 5,
        gcTime: 1000 * 60 * 60 * 24 * 7,
        // membership changes rarely and the mutations that change it invalidate this;
        // a refetch on mount would walk every page the reader had scrolled through
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
      },
    ),
  );

  const members = useMemo(
    () => infiniteData?.pages.flatMap((page) => page.items) ?? [],
    [infiniteData],
  );

  const sentinelReference = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const firstEntry = entries[0];
        if (
          typeof firstEntry?.isIntersecting === 'boolean' &&
          firstEntry.isIntersecting &&
          typeof hasNextPage === 'boolean' &&
          hasNextPage &&
          !isFetchingNextPage
        ) {
          fetchNextPage().catch(() => {});
        }
      },
      { threshold: 0.1 },
    );

    const sentinel = sentinelReference.current;
    if (sentinel) observer.observe(sentinel);

    return (): void => {
      observer.disconnect();
    };
    // `enabled` belongs in these deps: the sentinel only exists once the details have loaded
    // and the list mounted with them, and this re-runs after the render that mounted it
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, chatId, enabled]);

  return {
    members,
    sentinelReference,
  };
};
