'use client';

import type {
  OpenableChat,
  OpenedPrivateChat,
} from '@/features/payload-cms/components/chat-manager/private-chat-view';
import type { PrivateChatReason } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import { PRIVATE_CHAT_REASONS } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import {
  privateChatReasonLabels,
  auditLogTexts as texts,
} from '@/features/payload-cms/payload-cms/audit-log/audit-log-texts';
import { ConfirmationModal } from '@/features/payload-cms/payload-cms/components/shared/confirmation-modal';
import { useTRPC } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { Banner, FieldLabel, ReactSelect, TextInput } from '@payloadcms/ui';
import { useMutation } from '@tanstack/react-query';
import type React from 'react';
import { useState } from 'react';

const title: StaticTranslationString = {
  de: 'Privaten Chat öffnen?',
  en: 'Open a private chat?',
  fr: 'Ouvrir un chat privé ?',
};
const notAMember: StaticTranslationString = {
  de: 'Du bist nicht Mitglied dieses Chats.',
  en: 'You are not a member of this chat.',
  fr: 'Tu n’es pas membre de ce chat.',
};
const warning: StaticTranslationString = {
  de: 'Dein Zugriff wird im Protokoll festgehalten: dein Name, die Zeit, der Chat und dein Grund. Der Eintrag lässt sich nicht löschen.',
  en: 'Your access is recorded in the audit log: your name, the time, the chat and your reason. The entry cannot be deleted.',
  fr: 'Ton accès est inscrit dans le journal : ton nom, l’heure, le chat et ton motif. L’entrée ne peut pas être supprimée.',
};
const noteLabel: StaticTranslationString = {
  de: 'Kurze Begründung',
  en: 'Short explanation',
  fr: 'Brève explication',
};
const confirm: StaticTranslationString = {
  de: 'Chat öffnen',
  en: 'Open chat',
  fr: 'Ouvrir le chat',
};
const opening: StaticTranslationString = {
  de: 'Wird geöffnet …',
  en: 'Opening …',
  fr: 'Ouverture …',
};
const failed: StaticTranslationString = {
  de: 'Der Chat wurde nicht geöffnet. Versuche es nochmals.',
  en: 'The chat was not opened. Please try again.',
  fr: 'Le chat n’a pas été ouvert. Réessaie.',
};

const NOTE_MAX_LENGTH = 500;

/** Warns that opening a private chat is recorded, and asks why it is opened. */
export const OpenPrivateChatDialog: React.FC<{
  chat: OpenableChat;
  locale: Locale;
  onClose: () => void;
  onOpened: (chat: OpenedPrivateChat) => void;
}> = ({ chat, locale, onClose, onOpened }) => {
  const trpc = useTRPC();
  const [reason, setReason] = useState<PrivateChatReason>();
  const [note, setNote] = useState('');
  const { mutate, isPending, isError } = useMutation(
    trpc.admin.openPrivateChat.mutationOptions({
      onSuccess: (opened) => onOpened({ ...chat, ...opened }),
    }),
  );
  const memberNames = chat.members.map((member) => member.name).join(', ');
  const options = PRIVATE_CHAT_REASONS.map((value) => ({
    value,
    label: privateChatReasonLabels[value][locale],
  }));

  const selected = options.find((option) => option.value === reason);

  return (
    <ConfirmationModal
      isOpen
      locale={locale}
      title={title[locale]}
      confirmLabel={confirm[locale]}
      submittingText={opening[locale]}
      isSubmitting={isPending}
      confirmDisabled={reason === undefined || note.trim() === ''}
      onClose={onClose}
      onConfirm={() => {
        if (reason !== undefined) mutate({ chatId: chat.id, reason, note });
      }}
    >
      <div className="flex flex-col gap-4">
        <p className="m-0">
          <strong>{chat.name === '' ? memberNames : `${chat.name} (${memberNames})`}</strong>.{' '}
          {notAMember[locale]}
        </p>
        <Banner type="warning" className="m-0">
          {warning[locale]}
        </Banner>
        <div>
          <FieldLabel htmlFor="private-chat-reason" label={texts.reason[locale]} required />
          <ReactSelect
            inputId="private-chat-reason"
            isClearable={false}
            isSearchable={false}
            options={options}
            {...(selected === undefined ? {} : { value: selected })}
            onChange={(option) => {
              if (!Array.isArray(option)) setReason(option.value as PrivateChatReason);
            }}
          />
        </div>
        <TextInput
          path="private-chat-note"
          label={noteLabel[locale]}
          required
          value={note}
          onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
            setNote(event.target.value.slice(0, NOTE_MAX_LENGTH))
          }
        />
        {isError && (
          <Banner type="error" className="m-0">
            {failed[locale]}
          </Banner>
        )}
      </div>
    </ConfirmationModal>
  );
};
