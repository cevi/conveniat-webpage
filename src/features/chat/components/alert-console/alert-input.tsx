'use client';

import { Button } from '@/components/ui/buttons/button';
import { formFieldClassName } from '@/components/ui/field';
import { useAutoResizeTextarea } from '@/features/chat/components/chat-view/chat-text-area-input/hooks/use-auto-resize-textarea';
import { useImageUpload } from '@/features/chat/hooks/use-image-upload';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { chatErrorTexts } from '@/lib/chat-error-texts';
import type { ChatImageDetails } from '@/lib/chat-images';
import { CHAT_MESSAGE_MAX_LENGTH } from '@/lib/chat-message-limits';
import type { MessageType } from '@/lib/prisma/enums';
import { useTRPC } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { userErrorMessage } from '@/utils/user-error-message';
import type { LucideIcon } from 'lucide-react';
import { Eye, Lock, Paperclip, Send } from 'lucide-react';
import type React from 'react';
import { useRef, useState } from 'react';

import { useMutation } from '@tanstack/react-query';

const messagePlaceholder: StaticTranslationString = {
  de: 'Nachricht an {name}',
  en: 'Message to {name}',
  fr: 'Message à {name}',
};

const sendLabel: StaticTranslationString = { de: 'Senden', en: 'Send', fr: 'Envoyer' };

const attachImageText: StaticTranslationString = {
  de: 'Bild senden',
  en: 'Send an image',
  fr: 'Envoyer une image',
};

const tooLongText: StaticTranslationString = {
  de: '{count}/{max} Zeichen, geht als mehrere Nachrichten raus',
  en: '{count}/{max} characters, goes out as several messages',
  fr: '{count}/{max} caractères, part en plusieurs messages',
};

const offlineText: StaticTranslationString = {
  de: 'Ohne Verbindung geht keine Nachricht raus. Der Text bleibt stehen.',
  en: 'Without a connection no message goes out. The text stays here.',
  fr: 'Sans connexion, aucun message ne part. Le texte reste ici.',
};

const sendFailedText: StaticTranslationString = {
  de: 'Die Nachricht ging nicht raus. Sie steht wieder im Feld.',
  en: 'The message did not go out. It is back in the field.',
  fr: "Le message n'est pas parti. Il est de retour dans le champ.",
};

const uploadFailedText: StaticTranslationString = {
  de: 'Das Bild konnte nicht gesendet werden.',
  en: 'The image could not be sent.',
  fr: "L'image n'a pas pu être envoyée.",
};

const lockedText: StaticTranslationString = {
  de: 'Dieser Alarm ist abgeschlossen. Niemand kann mehr schreiben.',
  en: 'This alert is closed. Nobody can write any more.',
  fr: 'Cette alerte est close. Plus personne ne peut écrire.',
};

const readOnlyText: StaticTranslationString = {
  de: 'Du liest mit. Antworten, anrufen und abschliessen kann nur die Einsatzzentrale.',
  en: 'You are reading along. Only the Einsatzzentrale answers, calls and closes.',
  fr: 'Tu lis. Seule l’Einsatzzentrale répond, appelle et clôt.',
};

/**
 * Why nobody writes here: a neutral notice with an icon, in the place of the composer. `action` is
 * the way out of it, under the text.
 */
export const AlertComposerNotice: React.FC<{
  icon: LucideIcon;
  text: string;
  action?: React.ReactNode;
}> = ({ icon: Icon, text, action }) => (
  <div className="bg-quiet flex flex-col gap-3 rounded-[14px] p-3">
    <div className="flex items-center gap-3 px-1 text-sm text-balance text-green-700">
      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1">{text}</span>
    </div>
    {action}
  </div>
);

/** The notice for somebody who reads the alerts without handling them. */
export const AlertReadOnlyNotice: React.FC<{ locale: Locale }> = ({ locale }) => (
  <AlertComposerNotice icon={Eye} text={readOnlyText[locale]} />
);

/** Splits a long text at spaces into messages the server takes, five at most. */
const splitIntoMessages = (text: string): string[] => {
  const chunks: string[] = [];
  let remaining = text;
  while (remaining.length > 0 && chunks.length < 5) {
    if (remaining.length <= CHAT_MESSAGE_MAX_LENGTH) {
      chunks.push(remaining);
      break;
    }
    let breakPoint = CHAT_MESSAGE_MAX_LENGTH;
    const searchStart = Math.max(0, CHAT_MESSAGE_MAX_LENGTH - 200);
    for (let index = CHAT_MESSAGE_MAX_LENGTH; index >= searchStart; index--) {
      if (remaining[index] === ' ' || remaining[index] === '\n') {
        breakPoint = index;
        break;
      }
    }
    chunks.push(remaining.slice(0, breakPoint));
    remaining = remaining.slice(breakPoint).trimStart();
  }
  return chunks;
};

interface AlertInputProperties {
  chatId: string;
  /** Who reads the message, for the empty field. */
  recipient: string;
  onSendMessage: (content: string, type?: MessageType, image?: ChatImageDetails) => Promise<void>;
  sending: boolean;
  /** the alert is closed, so nobody writes in it until it is reopened */
  locked: boolean;
  /** the button that reopens it, for the notice in the place of the field */
  reopenAction: React.ReactNode;
  locale: Locale;
}

/**
 * The Einsatzzentrale's answer to an alert. Nothing is queued: without a connection the send
 * button is off and the text stays, and a send that fails puts its text back, so a message never
 * looks sent while nobody got it.
 */
export const AlertInput: React.FC<AlertInputProperties> = ({
  chatId,
  recipient,
  onSendMessage,
  sending,
  locked,
  reopenAction,
  locale,
}) => {
  const trpc = useTRPC();
  const isOnline = useOnlineStatus();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | undefined>();
  const fileInputReference = useRef<HTMLInputElement>(null);
  const { textareaRef, resize } = useAutoResizeTextarea(text);
  const uploadUrlMutation = useMutation(trpc.admin.getAdminUploadUrl.mutationOptions());

  const { uploadImage, isPending: isUploading } = useImageUpload({
    chatId,
    onSuccess: () => {},
    onError: () => setError(uploadFailedText[locale]),
    uploadUrlMutation,
    sendMessageMutation: {
      mutate: ({ content, type, image }) => {
        onSendMessage(content, type, image).catch(() => setError(uploadFailedText[locale]));
      },
      isPending: sending,
    },
  });

  if (locked) {
    // what failed before the alert was closed says nothing once it is open again
    if (error !== undefined) setError(undefined);
    return <AlertComposerNotice icon={Lock} text={lockedText[locale]} action={reopenAction} />;
  }

  const isTooLong = text.length > CHAT_MESSAGE_MAX_LENGTH;
  const canSend = isOnline && !sending && !isUploading && text.trim() !== '';

  const send = async (): Promise<void> => {
    if (!canSend) return;
    const content = text;
    setText('');
    setError(undefined);
    resize();
    const chunks = isTooLong ? splitIntoMessages(content) : [content];
    let sent = 0;
    try {
      for (const chunk of chunks) {
        await onSendMessage(chunk.trim());
        sent += 1;
      }
    } catch (sendError) {
      // whatever was typed meanwhile stays, and the part that was not sent comes back in front
      // of it; the parts before it reached the reporter and are not sent twice
      const unsent = chunks.slice(sent).join('\n');
      setText((typed) => (typed === '' ? unsent : `${unsent}\n${typed}`));
      setError(`${userErrorMessage(sendError, locale, chatErrorTexts)} ${sendFailedText[locale]}`);
    }
    textareaRef.current?.focus();
  };

  const placeholder = messagePlaceholder[locale].replace('{name}', () => recipient);
  return (
    <div className="flex flex-col gap-2">
      {error !== undefined && (
        <p
          role="alert"
          className="bg-danger-soft text-danger-text rounded-[12px] px-3 py-2 text-sm font-semibold"
        >
          {error}
        </p>
      )}
      <div className="flex items-end gap-2">
        <div className={cn(formFieldClassName, 'flex-1 items-end')}>
          <input
            ref={fileInputReference}
            type="file"
            className="hidden"
            accept="image/*"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void uploadImage(file);
            }}
          />
          <button
            type="button"
            onClick={() => fileInputReference.current?.click()}
            disabled={!isOnline || isUploading}
            aria-label={attachImageText[locale]}
            className="focus-visible:focus-surface flex h-[42px] w-[42px] shrink-0 cursor-pointer items-center justify-center rounded-[11px] text-green-700 hover:text-green-900 disabled:cursor-default disabled:opacity-50"
          >
            <Paperclip className="h-5 w-5" aria-hidden="true" />
          </button>
          <textarea
            ref={textareaRef}
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              // only with a mouse or trackpad: a phone keyboard has no Shift+Enter
              const hasFinePointer = globalThis.matchMedia('(pointer: fine)').matches;
              if (event.key === 'Enter' && !event.shiftKey && hasFinePointer) {
                event.preventDefault();
                void send();
              }
            }}
            placeholder={placeholder}
            aria-label={placeholder}
            rows={1}
            style={{ minHeight: '42px', maxHeight: '138px' }}
            className="block min-w-0 flex-1 resize-none border-0 bg-transparent py-[9px] pr-[14px] pl-0 text-[16px] leading-[24px] text-green-900 outline-hidden placeholder:truncate placeholder:text-green-500"
          />
        </div>
        <Button
          onClick={() => void send()}
          variant="primary"
          aria-label={sendLabel[locale]}
          disabled={!canSend}
          className="disabled:bg-quiet h-[44px] w-[44px] shrink-0 rounded-[12px] p-0 disabled:text-green-500 disabled:opacity-100 [&_svg]:size-5"
        >
          <Send aria-hidden="true" />
        </Button>
      </div>
      {!isOnline && <p className="text-danger-text px-1 text-[13px]">{offlineText[locale]}</p>}
      {isOnline && isTooLong && (
        <p className="px-1 text-[13px] text-green-700 tabular-nums">
          {tooLongText[locale]
            .replace('{count}', String(text.length))
            .replace('{max}', String(CHAT_MESSAGE_MAX_LENGTH))}
        </p>
      )}
    </div>
  );
};
