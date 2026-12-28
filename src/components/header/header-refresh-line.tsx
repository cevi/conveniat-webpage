'use client';

import { useOnlineStatus } from '@/hooks/use-online-status';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

import { useIsFetching } from '@tanstack/react-query';

/**
 * A thin line moving along the bottom of the app header while data saved before this start is
 * refreshed. The page already shows the saved data, so a refresh that takes less than a second
 * stays unseen, and later refreshes, like the programme's every two minutes, never show it.
 */
export const HeaderRefreshLine: React.FC = () => {
  const isOnline = useOnlineStatus();
  const refreshing = useIsFetching({
    predicate: ({ state }) =>
      state.data !== undefined && state.dataUpdatedAt < performance.timeOrigin,
  });
  // requests already sent run into their timeout below the offline banner, which says enough
  const isRefreshing = isOnline && refreshing > 0;

  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute inset-x-0 -bottom-0.5 h-0.5 overflow-hidden opacity-0 transition-opacity duration-150',
        isRefreshing && 'opacity-100 delay-1000',
      )}
    >
      {isRefreshing && (
        <div className="bg-conveniat-green motion-safe:animate-refresh-line h-full w-1/3 motion-reduce:w-full" />
      )}
    </div>
  );
};
