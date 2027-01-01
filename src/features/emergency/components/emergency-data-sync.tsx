'use client';

import { useTRPC } from '@/trpc/client';
import { useQuery } from '@tanstack/react-query';

/**
 * Keeps the phone numbers and the emergency cards on every phone, also for somebody who never
 * opened Notfall: mounted in the app shell, it asks for them on every start, and the persisted
 * query cache holds the answer for Notfall without signal. While it is mounted nothing drops them
 * from that cache, however long the app stays open offline.
 */
export const EmergencyDataSync = (): null => {
  const trpc = useTRPC();
  // eslint-disable-next-line unicorn/no-useless-undefined
  useQuery(trpc.emergency.getAlertSettings.queryOptions(undefined));
  useQuery(trpc.emergency.getEmergencyCards.queryOptions());
  return null;
};
