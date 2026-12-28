'use client';
import { useAuthStatus } from '@/hooks/use-auth-status';
import type { PushSwitch } from '@/lib/push-switches';
import { useTRPC } from '@/trpc/client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

/** Which pushes the user gets, by switch; `undefined` until it is known. */
export const usePushSwitches = (): Record<PushSwitch, boolean> | undefined => {
  const trpc = useTRPC();
  const isAuthenticated = useAuthStatus() === 'authenticated';
  const { data } = useQuery(
    trpc.pushSwitches.getPushSwitches.queryOptions(undefined, {
      enabled: isAuthenticated,
      // the cache on the phone is written with a delay, so after a quick exit it holds the state
      // from before the last change, and another device may have changed it too
      refetchOnMount: 'always',
    }),
  );
  if (data === undefined) return undefined;

  // the persisted query cache may hold a shape from an older version; what it lacks is on
  const isOn = (name: PushSwitch): boolean => (data as Record<string, unknown>)[name] !== false;
  return {
    announcements: isOn('announcements'),
    chats: isOn('chats'),
    forum: isOn('forum'),
    reminders: isOn('reminders'),
  };
};

interface UsePushSwitchResult {
  /** `undefined` until it is known; a change counts once the server stored it */
  isOn: boolean | undefined;
  setIsOn: (enabled: boolean) => void;
  isSaving: boolean;
  isError: boolean;
}

/**
 * One of the switches that say which pushes the user gets. It changes only with the server's
 * answer: a switch that moved without a network would claim something is off that still arrives.
 */
export const usePushSwitch = (name: PushSwitch): UsePushSwitchResult => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const switches = usePushSwitches();
  const update = useMutation(
    trpc.pushSwitches.updatePushSwitch.mutationOptions({
      // one after the other: each answer holds all switches, and one that overtook another would
      // show the switch tapped last as it was before
      scope: { id: 'push-switches' },
      onSuccess: async (stored) => {
        // an answer still on its way was read before the change
        await queryClient.cancelQueries(trpc.pushSwitches.getPushSwitches.pathFilter());
        queryClient.setQueryData(trpc.pushSwitches.getPushSwitches.queryKey(), stored);
      },
    }),
  );

  return {
    isOn: switches?.[name],
    setIsOn: (enabled) => update.mutate({ name, enabled }),
    isSaving: update.isPending,
    isError: update.isError,
  };
};
