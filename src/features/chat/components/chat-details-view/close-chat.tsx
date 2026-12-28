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
import { useArchiveChatMutation } from '@/features/chat/hooks/use-archive-chat-mutation';
import { useChatDetail } from '@/features/chat/hooks/use-chats';
import { useUserCanArchiveChat } from '@/features/chat/hooks/use-user-can-archive';
import { memberCountOf } from '@/features/chat/utils/chat-summary';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { Lock } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';

const closeText: StaticTranslationString = {
  de: 'Chat für alle schliessen',
  en: 'Close chat for everyone',
  fr: 'Fermer le chat pour tout le monde',
};

const closeDetailText: StaticTranslationString = {
  de: 'Niemand kann mehr schreiben. Der Verlauf bleibt lesbar.',
  en: 'Nobody can write any more. The history stays readable.',
  fr: 'Plus personne ne peut écrire. L’historique reste lisible.',
};

/** The question names the chat, so closing the wrong one shows before it happens. */
const questionText: StaticTranslationString = {
  de: '«{name}» für alle schliessen?',
  en: 'Close “{name}” for everyone?',
  fr: 'Fermer « {name} » pour tout le monde ?',
};

const consequenceText: StaticTranslationString = {
  de: 'Niemand kann mehr Nachrichten in diesem Chat schreiben. Der bisherige Verlauf bleibt für alle {count} Teilnehmenden lesbar, bis sie den Chat selbst ausblenden.',
  en: 'Nobody can send messages in this chat any more. The history stays readable for all {count} participants until they hide the chat themselves.',
  fr: 'Plus personne ne peut écrire dans ce chat. L’historique reste lisible pour les {count} participant·e·s jusqu’à ce que chacun masque le chat.',
};

const cancelText: StaticTranslationString = {
  de: 'Abbrechen',
  en: 'Cancel',
  fr: 'Annuler',
};

const confirmText: StaticTranslationString = {
  de: 'Für alle schliessen',
  en: 'Close for everyone',
  fr: 'Fermer pour tout le monde',
};

/** The question before closing a group for everyone: it says for how many, and what stays. */
const CloseChatDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  name: string;
  participantCount: number;
  onConfirm: () => void;
  locale: Locale;
}> = ({ open, onOpenChange, name, participantCount, onConfirm, locale }) => (
  <AlertDialog open={open} onOpenChange={onOpenChange}>
    <AlertDialogContent>
      <AlertDialogHeader>
        {/* a function, as a name may hold a `$` that a plain replacement would read */}
        <AlertDialogTitle>{questionText[locale].replace('{name}', () => name)}</AlertDialogTitle>
        <AlertDialogDescription>
          {consequenceText[locale].replace('{count}', String(participantCount))}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>{cancelText[locale]}</AlertDialogCancel>
        <AlertDialogAction variant="destructive" onClick={onConfirm}>
          <Lock aria-hidden="true" />
          {confirmText[locale]}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);

/**
 * Lets a group's owner or admin close it for everyone, in red and only after a question, as the
 * app has no way to open it again. Nobody else sees the row, not even disabled.
 */
export const CloseChat: React.FC = () => {
  const chatId = useChatId();
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const canClose = useUserCanArchiveChat(chatId);
  const { data: chatDetails } = useChatDetail(chatId);
  const { mutate: closeChat } = useArchiveChatMutation();
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  if (!canClose || chatDetails === undefined) return <></>;

  return (
    <>
      <ListRow tone="danger" onClick={() => setIsDialogOpen(true)}>
        <Lock className="text-danger-text h-5 w-5 shrink-0" aria-hidden="true" />
        <span className="min-w-0">
          <span className="text-danger-text block text-[15px] font-semibold">
            {closeText[locale]}
          </span>
          <span className="block text-[13px] text-green-700">{closeDetailText[locale]}</span>
        </span>
      </ListRow>
      <CloseChatDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        name={chatDetails.name}
        participantCount={memberCountOf(chatDetails)}
        onConfirm={() => closeChat({ chatUuid: chatId })}
        locale={locale}
      />
    </>
  );
};
