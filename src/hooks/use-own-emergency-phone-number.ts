'use client';
import { useAuthStatus } from '@/hooks/use-auth-status';
import { useTRPC } from '@/trpc/client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

interface UseOwnEmergencyPhoneNumberResult {
  /** `undefined` until it is known, `null` when the user left none */
  phoneNumber: string | null | undefined;
  save: (phoneNumber: string) => Promise<void>;
  remove: () => Promise<void>;
  isSaving: boolean;
  isRemoving: boolean;
  hasFailed: boolean;
}

/**
 * The number the user left for emergencies. It changes only with the server's answer, and without
 * a network the change fails at once: one that waited for the network would look saved while the
 * Einsatzzentrale does not have it.
 */
export const useOwnEmergencyPhoneNumber = (): UseOwnEmergencyPhoneNumberResult => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const isAuthenticated = useAuthStatus() === 'authenticated';
  const { data } = useQuery(
    trpc.emergencyPhoneNumber.getOwnEmergencyPhoneNumber.queryOptions(undefined, {
      enabled: isAuthenticated,
      // another device may have changed it
      refetchOnMount: 'always',
    }),
  );

  const onSuccess = async (stored: { phoneNumber: string | null }): Promise<void> => {
    // an answer still on its way was read before the change
    await queryClient.cancelQueries(
      trpc.emergencyPhoneNumber.getOwnEmergencyPhoneNumber.pathFilter(),
    );
    queryClient.setQueryData(
      trpc.emergencyPhoneNumber.getOwnEmergencyPhoneNumber.queryKey(),
      stored,
    );
  };
  const update = useMutation(
    trpc.emergencyPhoneNumber.updateOwnEmergencyPhoneNumber.mutationOptions({
      onSuccess,
    }),
  );
  const deletion = useMutation(
    trpc.emergencyPhoneNumber.deleteOwnEmergencyPhoneNumber.mutationOptions({
      onSuccess,
    }),
  );

  return {
    phoneNumber: data?.phoneNumber,
    save: async (phoneNumber): Promise<void> => {
      deletion.reset();
      await update.mutateAsync({ phoneNumber });
    },
    remove: async (): Promise<void> => {
      update.reset();
      await deletion.mutateAsync();
    },
    isSaving: update.isPending,
    isRemoving: deletion.isPending,
    hasFailed: update.isError || deletion.isError,
  };
};
