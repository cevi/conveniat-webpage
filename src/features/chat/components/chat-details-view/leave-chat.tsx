'use client';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { ListRow } from '@/components/ui/list-row';
import { useChatId } from '@/features/chat/context/chat-id-context';
import { useChatDetail } from '@/features/chat/hooks/use-chats';
import { useLeaveChatMutation } from '@/features/chat/hooks/use-leave-chat-mutation';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { chatErrorTexts } from '@/lib/chat-error-texts';
import { ChatMembershipPermission } from '@/lib/prisma/enums';
import { useTRPC } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { userErrorMessage } from '@/utils/user-error-message';
import { Loader2, LogOut } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';

import { useQuery } from '@tanstack/react-query';

const localizedLeaveGroup: StaticTranslationString = {
  en: 'Leave group',
  de: 'Gruppe verlassen',
  fr: 'Quitter le groupe',
};

/** The question names the chat, so leaving the wrong one shows before it happens. */
const localizedLeaveNamedChat: StaticTranslationString = {
  en: 'Leave “{name}”?',
  de: '«{name}» verlassen?',
  fr: 'Quitter « {name} » ?',
};

const localizedLeaveChatWarning: StaticTranslationString = {
  en:
    'You will no longer receive or see the messages of this chat. The other members see ' +
    'that you left. An admin can add you again later.',
  de:
    'Du erhältst und siehst die Nachrichten dieses Chats nicht mehr. Die anderen Mitglieder ' +
    'sehen, dass du ihn verlassen hast. Ein Admin kann dich später wieder hinzufügen.',
  fr:
    'Tu ne recevras et ne verras plus les messages de ce chat. Les autres membres verront que ' +
    'tu l’as quitté. Un admin pourra t’y ajouter à nouveau plus tard.',
};

const localizedHandOverNotice: StaticTranslationString = {
  en: 'As you are its last owner, another member takes over the chat.',
  de: 'Da du den Chat als Letzte:r besitzt, übernimmt ein anderes Mitglied die Leitung.',
  fr: 'Comme tu es la dernière personne propriétaire du chat, un autre membre le reprend.',
};

const localizedLeaveFailed: StaticTranslationString = {
  en: 'Leaving the chat failed. Please try again.',
  de: 'Der Chat konnte nicht verlassen werden. Bitte versuche es erneut.',
  fr: 'Impossible de quitter le chat. Réessaie.',
};

const localizedCancel: StaticTranslationString = {
  en: 'Cancel',
  de: 'Abbrechen',
  fr: 'Annuler',
};

/** The confirming button; the question above it says what is left. */
const localizedLeave: StaticTranslationString = {
  en: 'Leave',
  de: 'Verlassen',
  fr: 'Quitter',
};

/**
 * The question before leaving a group chat, and the leaving. Reads the chat from the
 * surrounding `ChatIdProvider`, so the details and the chat list's actions ask the same.
 */
export const LeaveChatDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
}> = ({ open, onOpenChange }) => {
  const trpc = useTRPC();
  const chatId = useChatId();
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const leaveChatMutation = useLeaveChatMutation();

  const { data: currentUser } = useQuery(trpc.chat.user.queryOptions({}));
  const { data: chatDetails } = useChatDetail(chatId);
  const participants = chatDetails?.participants ?? [];
  const isOwner = participants.some(
    (p) => p.id === currentUser && p.chatPermission === ChatMembershipPermission.OWNER,
  );
  const isLastOwner =
    isOwner &&
    participants.length > 1 &&
    !participants.some(
      (p) => p.id !== currentUser && p.chatPermission === ChatMembershipPermission.OWNER,
    );

  // a chat whose details have not arrived yet is asked about without its name
  const chatName = chatDetails?.name ?? '';
  const title =
    chatName === ''
      ? localizedLeaveGroup[locale]
      : localizedLeaveNamedChat[locale].replace('{name}', () => chatName);

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        // a later opening starts without the error of this one
        if (!next) leaveChatMutation.reset();
        onOpenChange(next);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>
            {localizedLeaveChatWarning[locale]}
            {isLastOwner && ` ${localizedHandOverNotice[locale]}`}
          </AlertDialogDescription>
          {leaveChatMutation.isError && (
            <p className="text-danger-text text-sm font-semibold" role="alert">
              {userErrorMessage(
                leaveChatMutation.error,
                locale,
                chatErrorTexts,
                localizedLeaveFailed,
              )}
            </p>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{localizedCancel[locale]}</AlertDialogCancel>
          <AlertDialogAction
            onClick={(event) => {
              event.preventDefault();
              leaveChatMutation.mutate(
                { chatUuid: chatId },
                // the details navigate away; the chat list stays, so the question has to close
                { onSuccess: () => onOpenChange(false) },
              );
            }}
            disabled={leaveChatMutation.isPending}
            variant="destructive"
          >
            {leaveChatMutation.isPending ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <LogOut aria-hidden="true" />
            )}
            {localizedLeave[locale]}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

/**
 * Lets any member of a group chat leave it, whatever their permission: red, as only an admin
 * can bring them back.
 */
export const LeaveChat: React.FC = () => {
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  return (
    <>
      <ListRow tone="danger" onClick={() => setIsDialogOpen(true)}>
        <LogOut className="text-danger-text h-5 w-5 shrink-0" aria-hidden="true" />
        <span className="text-danger-text text-[15px] font-semibold">
          {localizedLeaveGroup[locale]}
        </span>
      </ListRow>
      <LeaveChatDialog open={isDialogOpen} onOpenChange={setIsDialogOpen} />
    </>
  );
};
