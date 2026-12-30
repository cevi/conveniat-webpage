'use client';

import { useOnlineStatus } from '@/hooks/use-online-status';
import { useState } from 'react';

export type ImageLoadStatus = 'loading' | 'loaded' | 'failed';

/**
 * How far the image under `source` got. A failed one is worth another request once the
 * connection is back or the user asks for it: render the `<img>` only while the status is not
 * `failed`, so that leaving that state mounts it again and the browser requests it anew.
 *
 * @param source - the URL of the image
 */
export const useImageLoad = (
  source: string | undefined,
): {
  status: ImageLoadStatus;
  handleLoad: () => void;
  handleError: () => void;
  retry: () => void;
} => {
  const isOnline = useOnlineStatus();
  const [wasOnline, setWasOnline] = useState(isOnline);
  // with the URL it belongs to: another image under the same component starts over
  const [settled, setSettled] = useState<{
    source: string | undefined;
    status: ImageLoadStatus;
  }>();

  const status = settled?.source === source ? (settled?.status ?? 'loading') : 'loading';
  const retry = (): void => setSettled(undefined);

  if (wasOnline !== isOnline) {
    setWasOnline(isOnline);
    if (isOnline && status === 'failed') retry();
  }

  return {
    status,
    handleLoad: () => setSettled({ source, status: 'loaded' }),
    handleError: () => setSettled({ source, status: 'failed' }),
    retry,
  };
};
