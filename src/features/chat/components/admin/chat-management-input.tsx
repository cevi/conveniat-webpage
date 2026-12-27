import { Button } from '@/components/ui/buttons/button';
import { useAutoResizeTextarea } from '@/features/chat/components/chat-view/chat-text-area-input/hooks/use-auto-resize-textarea';
import { useImageUpload } from '@/features/chat/hooks/use-image-upload';
import { CHAT_MESSAGE_MAX_LENGTH } from '@/features/chat/limits';
import type { MessageType } from '@/lib/prisma/enums';
import { useTRPC } from '@/trpc/client';
import { Paperclip, Send } from 'lucide-react';
import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useMutation } from '@tanstack/react-query';

interface ChatManagementInputProperties {
  chatId: string;
  onSendMessage: (content: string, type?: MessageType) => Promise<void>;
  sending: boolean;
  disabled: boolean;
  locale: string;
}

const messagePlaceholder: Record<string, string> = {
  de: 'Nachricht eingeben...',
  en: 'Type a message...',
  fr: 'Tapez un message...',
};

const messageTooLongText: Record<string, string> = {
  de: 'Nachricht zu lang',
  en: 'Message too long',
  fr: 'Message trop long',
};

const splitAndSendText: Record<string, string> = {
  de: 'Aufteilen & Senden',
  en: 'Split & Send',
  fr: 'Diviser et envoyer',
};

export const ChatManagementInput: React.FC<ChatManagementInputProperties> = ({
  chatId,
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
      alert('Failed to upload image: ' + error.message);
    },
    uploadUrlMutation: adminGetUploadUrlMutation,
    sendMessageMutation: {
      mutate: ({ content, type }) => {
        void onSendMessage(content, type);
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
    return (
      <div className="py-2 text-center text-sm text-(--theme-elevation-400) italic">
        This chat is resolved and locked.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      {isNearLimit && (
        <div
          className={`text-right text-xs ${isTooLong ? 'font-semibold text-(--theme-error-500)' : 'text-(--theme-warning-500)'}`}
        >
          {messageLength}/{CHAT_MESSAGE_MAX_LENGTH}
          {isTooLong && ` - ${messageTooLongText[locale] ?? messageTooLongText['en']}`}
        </div>
      )}
      <div className="flex items-end gap-2">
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
        <Button
          onClick={() => fileInputReference.current?.click()}
          size="icon"
          variant="outline"
          className="h-10 w-10 shrink-0 rounded-full border-(--theme-elevation-150) text-(--theme-elevation-500) hover:bg-(--theme-elevation-100) hover:text-[var(--theme-elevation-800)]"
          disabled={sending || isUploading}
        >
          <Paperclip className="h-5 w-5" />
        </Button>

        <textarea
          ref={(reference) => {
            // Combine refs
            textareaRef.current = reference;
          }}
          value={newMessage}
          onChange={(event) => {
            setNewMessage(event.target.value);
            // Trigger auto resize logic if needed, usually handled by hook on value change or manual call
          }}
          onKeyDown={handleKeyDown}
          placeholder={messagePlaceholder[locale] ?? messagePlaceholder['en']}
          className="flex-1 resize-none rounded border border-(--theme-elevation-150) bg-(--theme-input-bg) p-2 text-sm text-[var(--theme-elevation-800)] shadow-[0_2px_2px_-1px_rgba(0,0,0,0.1)] transition-[border,box-shadow] placeholder:text-[var(--theme-elevation-400)] hover:border-[var(--theme-elevation-250)] focus:border-[var(--theme-elevation-400)] focus:shadow-none focus:outline-none"
          rows={1}
          disabled={isUploading}
          style={{ minHeight: '40px', maxHeight: '200px' }}
        />

        {isTooLong ? (
          <Button
            onClick={() => {
              void handleSplitAndSend();
            }}
            disabled={sending || isUploading}
            className="rounded bg-(--theme-warning-500) px-4 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[var(--theme-warning-600)]"
          >
            {splitAndSendText[locale] ?? splitAndSendText['en']}
          </Button>
        ) : (
          <Button
            onClick={() => {
              void handleSendMessage();
            }}
            disabled={sending || newMessage.trim().length === 0 || isUploading}
            className="rounded bg-(--theme-success-500) px-6 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[var(--theme-success-600)] disabled:opacity-50"
          >
            {sending || isUploading ? '...' : <Send className="h-5 w-5" />}
          </Button>
        )}
      </div>
    </div>
  );
};
