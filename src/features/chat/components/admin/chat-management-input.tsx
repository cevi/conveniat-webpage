import {
  iconButtonClasses,
  primaryButtonClasses,
} from '@/features/chat/components/admin/admin-chat-styles';
import { useAutoResizeTextarea } from '@/features/chat/components/chat-view/chat-text-area-input/hooks/use-auto-resize-textarea';
import { useImageUpload } from '@/features/chat/hooks/use-image-upload';
import { CHAT_MESSAGE_MAX_LENGTH } from '@/features/chat/limits';
import type { ChatImageDetails } from '@/lib/chat-images';
import type { MessageType } from '@/lib/prisma/enums';
import { useTRPC } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { toast } from '@payloadcms/ui';
import { Paperclip } from 'lucide-react';
import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useMutation } from '@tanstack/react-query';

interface ChatManagementInputProperties {
  chatId: string;
  /** Who reads the message, for the empty field. */
  recipient: string;
  onSendMessage: (content: string, type?: MessageType, image?: ChatImageDetails) => Promise<void>;
  sending: boolean;
  disabled: boolean;
  locale: Locale;
}

const messagePlaceholder: StaticTranslationString = {
  de: 'Nachricht an {name}',
  en: 'Message to {name}',
  fr: 'Message à {name}',
};

const messageTooLongText: StaticTranslationString = {
  de: 'Nachricht zu lang',
  en: 'Message too long',
  fr: 'Message trop long',
};

const splitAndSendText: StaticTranslationString = {
  de: 'Aufteilen & Senden',
  en: 'Split & Send',
  fr: 'Diviser et envoyer',
};

const attachImageText: StaticTranslationString = {
  de: 'Bild senden',
  en: 'Send an image',
  fr: 'Envoyer une image',
};

const sendText: StaticTranslationString = { de: 'Senden', en: 'Send', fr: 'Envoyer' };

const uploadFailedText: StaticTranslationString = {
  de: 'Das Bild konnte nicht gesendet werden.',
  en: 'The image could not be sent.',
  fr: "L'image n'a pas pu être envoyée.",
};

const lockedText: StaticTranslationString = {
  de: 'Dieser Chat ist abgeschlossen und gesperrt.',
  en: 'This chat is resolved and locked.',
  fr: 'Ce chat est clos et verrouillé.',
};

/** A line in the place of the input, for a chat nobody can write into here. */
export const ChatManagementNotice: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="m-0 border-0 border-t border-solid border-(--theme-elevation-150) p-[16px] text-center text-[14px] text-(--theme-elevation-600)">
    {children}
  </p>
);

export const ChatManagementInput: React.FC<ChatManagementInputProperties> = ({
  chatId,
  recipient,
  onSendMessage,
  sending,
  disabled,
  locale,
}) => {
  const trpc = useTRPC();
  const [newMessage, setNewMessage] = useState('');
  const fileInputReference = useRef<HTMLInputElement>(null);
  const { textareaRef, resize } = useAutoResizeTextarea(newMessage);
  const previousSending = useRef(sending);

  const restoreFocus = useCallback((): void => {
    textareaRef.current?.focus();
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 50);
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 150);
  }, [textareaRef]);

  useEffect((): void => {
    if (previousSending.current && !sending) {
      restoreFocus();
    }
    previousSending.current = sending;
  }, [sending, restoreFocus]);

  useEffect((): void => {
    restoreFocus();
  }, [chatId, restoreFocus]);

  const adminGetUploadUrlMutation = useMutation(trpc.admin.getAdminUploadUrl.mutationOptions());

  const { uploadImage, isPending: isUploading } = useImageUpload({
    chatId,
    onSuccess: () => {},
    onError: (error) => {
      console.error('Failed to upload image:', error);
      toast.error(uploadFailedText[locale]);
    },
    uploadUrlMutation: adminGetUploadUrlMutation,
    sendMessageMutation: {
      mutate: ({ content, type, image }) => {
        void onSendMessage(content, type, image);
      },
      isPending: sending,
    },
  });

  // Override handleSendMessage to use the prop
  const handleSendMessage = async (): Promise<void> => {
    if (newMessage.trim().length === 0 || sending) return;
    const content = newMessage;
    setNewMessage('');
    resize();
    restoreFocus();
    await onSendMessage(content);
    restoreFocus();
  };

  const handleSplitAndSend = async (): Promise<void> => {
    const message = newMessage;
    const chunks: string[] = [];
    let remaining = message;
    while (remaining.length > 0) {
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
      if (chunks.length >= 5) break;
    }

    setNewMessage('');
    resize();
    restoreFocus();
    for (const chunk of chunks) {
      await onSendMessage(chunk);
    }
    restoreFocus();
  };

  const messageLength = newMessage.length;
  const isTooLong = messageLength > CHAT_MESSAGE_MAX_LENGTH;
  const isNearLimit = messageLength > CHAT_MESSAGE_MAX_LENGTH * 0.8;

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void handleSendMessage();
    }
  };

  if (disabled) {
    return <ChatManagementNotice>{lockedText[locale]}</ChatManagementNotice>;
  }

  const placeholder = messagePlaceholder[locale].replace('{name}', recipient);
  const isBusy = sending || isUploading;

  return (
    <div className="flex flex-col gap-[4px] px-[16px] pb-[16px] @max-[960px]:px-[12px] @max-[960px]:pb-[12px]">
      {isNearLimit && (
        <div
          className={cn('text-right text-[12px] text-(--theme-warning-600)', {
            'font-semibold text-(--theme-error-600)': isTooLong,
          })}
        >
          {messageLength}/{CHAT_MESSAGE_MAX_LENGTH}
          {isTooLong && ` - ${messageTooLongText[locale]}`}
        </div>
      )}
      <div className="flex items-end gap-[4px] rounded-[10px] border border-solid border-(--theme-elevation-500) p-[6px] focus-within:border-(--theme-elevation-800)">
        <input
          type="file"
          ref={fileInputReference}
          className="hidden"
          accept="image/*"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) {
              uploadImage(file).catch((error: unknown) => console.error(error));
            }
          }}
        />
        <button
          type="button"
          onClick={() => fileInputReference.current?.click()}
          disabled={isBusy}
          aria-label={attachImageText[locale]}
          title={attachImageText[locale]}
          className={iconButtonClasses}
        >
          <Paperclip className="size-[18px]" aria-hidden />
        </button>

        <textarea
          ref={textareaRef}
          value={newMessage}
          onChange={(event) => setNewMessage(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label={placeholder}
          className="box-border max-h-[200px] min-h-[38px] min-w-0 flex-1 resize-none border-0 bg-transparent px-[6px] py-[8px] [font-family:inherit] text-[15px] leading-[22px] text-(--theme-elevation-800) placeholder:text-(--theme-elevation-600) focus:outline-none @max-[960px]:min-h-[44px] @max-[960px]:py-[11px] @max-[960px]:text-[16px]"
          rows={1}
          disabled={isUploading}
        />

        <button
          type="button"
          className={primaryButtonClasses}
          disabled={isBusy || newMessage.trim().length === 0}
          onClick={() => void (isTooLong ? handleSplitAndSend() : handleSendMessage())}
        >
          {isBusy ? '...' : (isTooLong ? splitAndSendText : sendText)[locale]}
        </button>
      </div>
    </div>
  );
};
