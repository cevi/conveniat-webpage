'use client';

import { useChannelApiPath } from '@/features/payload-cms/payload-cms/components/chat-channel/use-channel-api-path';
import { useEffect, useState } from 'react';

/** Long enough to let a burst of clicks in a list settle into one request. */
const DELAY_MS = 400;

/** How far counting the people of an audience is. */
export type CountState =
  { status: 'loading' } | { status: 'failed' } | { status: 'done'; count: number };

/**
 * Counts the logged-in people the audience being edited reaches, again whenever it changes.
 * `audience` is the request body, as a string so an unchanged audience sends nothing.
 */
export const useAudienceCount = (audience: string): CountState => {
  const channelApiPath = useChannelApiPath();
  // the answer remembers its audience, so a changed selection reads as loading until it lands
  const [answer, setAnswer] = useState<{ audience: string; state: CountState } | undefined>();

  useEffect(() => {
    if (channelApiPath === undefined) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`${channelApiPath}/audience-preview`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: audience,
        signal: controller.signal,
      })
        .then(async (response) => {
          if (!response.ok) throw new Error(`HTTP ${String(response.status)}`);
          const { count } = (await response.json()) as { count: number };
          setAnswer({ audience, state: { status: 'done', count } });
        })
        .catch(() => {
          if (!controller.signal.aborted) setAnswer({ audience, state: { status: 'failed' } });
        });
    }, DELAY_MS);
    return (): void => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [channelApiPath, audience]);

  if (channelApiPath === undefined) return { status: 'failed' };
  return answer?.audience === audience ? answer.state : { status: 'loading' };
};
