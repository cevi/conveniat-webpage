'use client';

import { Button } from '@/components/ui/buttons/button';
import { toast } from '@/components/ui/toast';
import { chatErrorTexts } from '@/lib/chat-error-texts';
import { useTRPC } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { userErrorMessage } from '@/utils/user-error-message';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type React from 'react';

const texts = {
  added: {
    de: '{name} ist jetzt im Chat des Alarms.',
    en: '{name} is now in the chat of the alert.',
    fr: '{name} est maintenant dans le chat de l’alerte.',
  },
  addFailed: {
    de: 'Die Person konnte nicht hinzugefügt werden.',
    en: 'The person could not be added.',
    fr: "La personne n'a pas pu être ajoutée.",
  },
  add: { de: 'Hinzufügen', en: 'Add', fr: 'Ajouter' },
  addPerson: { de: '{name} hinzufügen', en: 'Add {name}', fr: 'Ajouter {name}' },
} satisfies Record<string, StaticTranslationString>;

interface AddToAlert {
  add: (userId: string) => void;
  /** who is being added right now */
  addingId: string | undefined;
}

/** Brings somebody into the chat of an alert, and says by name that they are in it or that it failed. */
export const useAddToAlert = (
  chatId: string,
  locale: Locale,
  nameOf: (userId: string) => string,
): AddToAlert => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const mutation = useMutation(
    trpc.admin.addMemberToChat.mutationOptions({
      onSuccess: async (_result, { userId }): Promise<void> => {
        const name = nameOf(userId);
        toast.success(texts.added[locale].replace('{name}', () => name));
        await Promise.all([
          queryClient.invalidateQueries(trpc.admin.getChatMessages.queryFilter({ chatId })),
          // it says which AVPs are in the chat
          queryClient.invalidateQueries(trpc.admin.getAlertReporter.queryFilter({ chatId })),
        ]);
      },
      onError: (error) => {
        toast.error(userErrorMessage(error, locale, chatErrorTexts, texts.addFailed));
      },
    }),
  );
  return {
    add: (userId) => mutation.mutate({ chatId, userId }),
    addingId: mutation.isPending ? mutation.variables.userId : undefined,
  };
};

/** The button at the end of a person's row; all of them wait while one person is being added. */
export const AddToAlertButton: React.FC<{
  userId: string;
  name: string;
  addToAlert: AddToAlert;
  locale: Locale;
}> = ({ userId, name, addToAlert: { add, addingId }, locale }) => (
  <Button
    variant="outlined"
    size="touch"
    disabled={addingId !== undefined}
    aria-label={texts.addPerson[locale].replace('{name}', () => name)}
    onClick={() => add(userId)}
    className={cn({ 'animate-pulse': addingId === userId })}
  >
    {texts.add[locale]}
  </Button>
);
