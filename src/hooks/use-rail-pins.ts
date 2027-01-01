'use client';
import { useAlertAccess } from '@/hooks/use-alert-access';
import { useAuthStatus } from '@/hooks/use-auth-status';
import type { RailPinId } from '@/lib/rail-pins';
import { defaultRailPinsFor, isDefaultRailPins, knownRailPins } from '@/lib/rail-pins';
import { useTRPC } from '@/trpc/client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

/**
 * The pages the user pinned to the rail of the desktop app, in their order, and the way to change
 * them. Like the Schnellzugriff, the choice belongs to the account and is kept on the server, so
 * it follows the user to every computer. Who never chose gets the default, the Einsatzzentrale for
 * whoever reads the alerts; a guest pins nothing.
 *
 * A change shows at once and is saved behind it. Offline the save waits for the network; a save
 * that fails puts back what the server has.
 *
 * @param enabled - whether the rail is on the screen; a phone never asks
 */
export const useRailPins = (
  enabled: boolean,
): {
  /** the chosen pins, or undefined while the choice or the default is not known */
  chosen: readonly RailPinId[] | undefined;
  defaults: readonly RailPinId[];
  isCustomized: boolean;
  saveFailed: boolean;
  setChosen: (next: readonly RailPinId[]) => void;
} => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const signedIn = useAuthStatus() === 'authenticated';
  const asks = enabled && signedIn;
  const alertAccess = useAlertAccess();
  const query = useQuery(trpc.railPins.getRailPins.queryOptions(undefined, { enabled: asks }));
  const update = useMutation(
    trpc.railPins.updateRailPins.mutationOptions({
      // one after the other, so the last change is the one that stays
      scope: { id: 'rail-pins' },
      onMutate: async ({ pins }) => {
        await queryClient.cancelQueries(trpc.railPins.getRailPins.pathFilter());
        queryClient.setQueryData(trpc.railPins.getRailPins.queryKey(), {
          pins: knownRailPins(pins) ?? null,
        });
      },
      onError: () => queryClient.invalidateQueries(trpc.railPins.getRailPins.pathFilter()),
    }),
  );

  const defaults = defaultRailPinsFor(alertAccess === 'read' || alertAccess === 'handle');
  // read defensively: the persisted cache may hold a shape of an older release
  const answer: unknown = query.data;
  const stored =
    typeof answer === 'object' && answer !== null
      ? knownRailPins((answer as Record<string, unknown>)['pins'])
      : undefined;
  // offline without a cached answer the query waits; the default is better than nothing
  const isKnown = answer !== undefined || query.fetchStatus !== 'fetching';
  const chosen = !asks || alertAccess === undefined || !isKnown ? undefined : (stored ?? defaults);

  return {
    chosen,
    defaults,
    isCustomized: chosen !== undefined && !isDefaultRailPins(chosen, defaults),
    saveFailed: update.isError,
    setChosen: (next) => update.mutate({ pins: [...next] }),
  };
};
