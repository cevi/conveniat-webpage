// hooks/use-message-input-logic.ts
import { Button } from '@/components/ui/buttons/button';
import { formFieldClassName } from '@/components/ui/field';
import type { ChatDetails } from '@/features/chat/api/types';
import { ComposerSkeleton } from '@/features/chat/components/chat-view/chat-skeleton';
import { useComposerEdit } from '@/features/chat/components/chat-view/chat-text-area-input/hooks/use-composer-edit';
import { useMessageInput } from '@/features/chat/components/chat-view/chat-text-area-input/hooks/use-message-input';
import { useStagedImage } from '@/features/chat/components/chat-view/chat-text-area-input/hooks/use-staged-image';
import { MessageQuote } from '@/features/chat/components/chat-view/message/message-quote';
import { useChatActions } from '@/features/chat/context/chat-actions-context';
import { useChatId } from '@/features/chat/context/chat-id-context';
import { useOptionalHideChatContext } from '@/features/chat/context/hide-chat-context';
import { useChatDetail } from '@/features/chat/hooks/use-chats';
import { useImageUpload } from '@/features/chat/hooks/use-image-upload';
import { useMessageSend } from '@/features/chat/hooks/use-message-send';
import { generateMessageId } from '@/features/chat/utils';
import { callerPermissionOf } from '@/features/chat/utils/chat-summary';
import { isMessageDeleted } from '@/features/chat/utils/message-deletion';
import {
  describeQuotedMessage,
  type QuotedMessageDescription,
} from '@/features/chat/utils/quoted-snippet';
import { splitDisplayName } from '@/features/chat/utils/split-display-name';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { canHideChat } from '@/lib/chat-action-permissions';
import { chatErrorTexts } from '@/lib/chat-error-texts';
import { CHAT_MESSAGE_MAX_LENGTH } from '@/lib/chat-message-limits';
import { isChatArchived } from '@/lib/chat-shared';

import { ChatCapability, ChatMembershipPermission, ChatStatus, ChatType } from '@/lib/prisma/enums';
import { useTRPC } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { noConnectionTranslation } from '@/utils/shared-translations';
import { cn } from '@/utils/tailwindcss-override';
import { userErrorMessage } from '@/utils/user-error-message';
import type { LucideIcon } from 'lucide-react';
import {
  Check,
  Image as ImageIcon,
  Lock,
  Megaphone,
  MessageSquareOff,
  Paperclip,
  Pencil,
  Send,
  X,
} from 'lucide-react';
import React from 'react';

import { useQuery } from '@tanstack/react-query';

const messageToPlaceholder: StaticTranslationString = {
  de: 'Nachricht an {name}',
  en: 'Message {name}',
  fr: 'Message à {name}',
};

const messagePlaceholder: StaticTranslationString = {
  de: 'Nachricht schreiben',
  en: 'Write a message',
  fr: 'Écrire un message',
};

const threadReplyPlaceholder: StaticTranslationString = {
  de: 'Im Thread antworten',
  en: 'Reply in thread',
  fr: 'Répondre dans le fil',
};

/** in a forum topic the thread is a post, and an answer to it a comment */
const commentPlaceholder: StaticTranslationString = {
  de: 'Kommentieren …',
  en: 'Write a comment …',
  fr: 'Commenter …',
};

/** in a private conversation with a Kernteam, an answer to the question */
const conversationPlaceholder: StaticTranslationString = {
  de: 'Antworten …',
  en: 'Reply …',
  fr: 'Répondre …',
};

const enterToSendHint: StaticTranslationString = {
  de: 'Enter zum Senden, Shift + Enter für eine neue Zeile',
  en: 'Enter to send, Shift + Enter for a new line',
  fr: 'Entrée pour envoyer, Maj + Entrée pour un saut de ligne',
};

const removeAttachmentText: StaticTranslationString = {
  de: 'Bild entfernen',
  en: 'Remove image',
  fr: "Retirer l'image",
};

const uploadFailedText: StaticTranslationString = {
  de: 'Hochladen fehlgeschlagen. Nochmals senden?',
  en: 'Upload failed. Send again?',
  fr: 'Échec du téléversement. Renvoyer ?',
};

const attachImageText: StaticTranslationString = {
  de: 'Bild anhängen',
  en: 'Attach image',
  fr: 'Joindre une image',
};

const chatClosedText: StaticTranslationString = {
  de: 'Dieser Chat ist geschlossen. Du kannst ihn weiterhin lesen.',
  en: 'This chat is closed. You can still read it.',
  fr: 'Ce chat est fermé. Tu peux toujours le lire.',
};

const hideText: StaticTranslationString = {
  de: 'Ausblenden',
  en: 'Hide',
  fr: 'Masquer',
};

const isGuestMessage: StaticTranslationString = {
  de: 'Du bist ein Gast in diesem Chat. Du kannst keine Nachrichten senden.',
  en: 'You are a guest in this chat. You cannot send messages.',
  fr: 'Tu es invité·e dans ce chat. Tu ne peux pas envoyer de messages.',
};

const onlyOrganisersWriteText: StaticTranslationString = {
  de: 'Hier schreiben nur die Organisatoren.',
  en: 'Only the organisers write here.',
  fr: 'Seuls les organisateurs écrivent ici.',
};

const isAnnouncementChannelMessage: StaticTranslationString = {
  de: 'Dies ist ein Ankündigungskanal. Du kannst hier keine Nachrichten senden.',
  en: 'This is an announcement channel. You cannot send messages here.',
  fr: "Il s'agit d'un canal d'annonces. Tu ne peux pas envoyer de messages ici.",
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

const messagingDisabledText: StaticTranslationString = {
  de: 'Nachrichten sind derzeit deaktiviert.',
  en: 'Messaging is currently disabled.',
  fr: 'La messagerie est actuellement désactivée.',
};

const sendLabel: StaticTranslationString = {
  de: 'Senden',
  en: 'Send',
  fr: 'Envoyer',
};

const cancelQuoteText: StaticTranslationString = {
  de: 'Antwort abbrechen',
  en: 'Cancel reply',
  fr: 'Annuler la réponse',
};

const deletedQuoteText: StaticTranslationString = {
  de: 'Gelöschte Nachricht',
  en: 'Deleted message',
  fr: 'Message supprimé',
};

const messageNotFoundText: StaticTranslationString = {
  de: 'Nachricht nicht gefunden',
  en: 'Message not found',
  fr: 'Message introuvable',
};

const replyingToText: StaticTranslationString = {
  de: 'Antwort an {name}',
  en: 'Replying to {name}',
  fr: 'Réponse à {name}',
};

const replyingToYourselfText: StaticTranslationString = {
  de: 'Antwort auf deine Nachricht',
  en: 'Replying to your message',
  fr: 'Réponse à ton message',
};

const replyingText: StaticTranslationString = {
  de: 'Antwort',
  en: 'Reply',
  fr: 'Réponse',
};

const emergencyLockedText: StaticTranslationString = {
  de: 'Dieser Notfall wurde als abgeschlossen markiert. Es können keine Nachrichten mehr gesendet werden.',
  en: 'This emergency alert has been marked as completed. No further messages can be sent.',
  fr: "Cette alerte d'urgence a été marquée comme terminée. Plus aucun message ne peut être envoyé.",
};

const editingMessageText: StaticTranslationString = {
  de: 'Nachricht bearbeiten',
  en: 'Edit message',
  fr: 'Modifier le message',
};

const cancelEditText: StaticTranslationString = {
  de: 'Bearbeiten abbrechen',
  en: 'Cancel editing',
  fr: 'Annuler la modification',
};

const saveEditText: StaticTranslationString = {
  de: 'Änderung speichern',
  en: 'Save change',
  fr: 'Enregistrer la modification',
};

const editOfflineHintText: StaticTranslationString = {
  de: 'Zum Bearbeiten brauchst du eine Verbindung',
  en: 'You need a connection to edit',
  fr: 'Il te faut une connexion pour modifier',
};

export const ChatTextAreaInput: React.FC = () => {
  const trpc = useTRPC();
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const fileInputReference = React.useRef<HTMLInputElement>(null);
  const { activeThreadId, quotedMessageId, cancelQuote } = useChatActions();

  const { data: currentUser } = useQuery(trpc.chat.user.queryOptions({}));
  const chatId = useChatId();
  const { data: chatDetails } = useChatDetail(chatId);

  const sendMessageMutation = useMessageSend();

  const {
    textareaProps,
    handleSendMessage,
    sendText,
    takeMessage,
    restoreMessage,
    resizeTextarea,
    isSendButtonDisabled,
    messageLength,
    isGlobalMessagingDisabled,
    sendError,
    reportSendRefusal,
  } = useMessageInput();

  // the thread this composer writes in, as when it mounted, like its draft
  const [composerThreadId] = React.useState(() => activeThreadId);
  const edit = useComposerEdit({
    composerThreadId,
    locale,
    textareaReference: textareaProps.ref,
    resizeTextarea,
  });
  const isEditing = edit.editingMessage !== undefined;

  const isGuest = callerPermissionOf(chatDetails, currentUser) === ChatMembershipPermission.GUEST;

  const hasThreadsCapability = chatDetails?.capabilities.includes(ChatCapability.THREADS) ?? false;

  const hasThreadRepliesCapability =
    chatDetails?.capabilities.includes(ChatCapability.THREAD_REPLIES) ?? false;

  // Guests are allowed to type/send if they are currently replying inside a thread view,
  // AND the chat has both THREADS and THREAD_REPLIES capabilities enabled.
  const isAllowedGuestThreadReplies =
    isGuest && !!activeThreadId && hasThreadsCapability && hasThreadRepliesCapability;

  const canUploadPictures =
    chatDetails?.capabilities.includes(ChatCapability.PICTURE_UPLOAD) ?? false;

  const canSendMessagesInChat =
    chatDetails?.capabilities.includes(ChatCapability.CAN_SEND_MESSAGES) ?? true;

  const isOnline = useOnlineStatus();
  // why the staged image was not sent, shown next to it
  const [uploadError, setUploadError] = React.useState<string>();
  const { uploadImage, isUploading } = useImageUpload({
    chatId,
    onError: (error) =>
      setUploadError(userErrorMessage(error, locale, chatErrorTexts, uploadFailedText)),
    onSendError: reportSendRefusal,
  });
  const { stagedImage, stageImage, clearStagedImage } = useStagedImage();
  const hasUploadFailed = uploadError !== undefined;
  // a HEIC outside Safari has no preview until it is converted on send
  const [brokenPreviewUrl, setBrokenPreviewUrl] = React.useState<string>();

  // Picking an image only stages it above the text; it is sent together with the text.
  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    if (file) {
      setUploadError(undefined);
      stageImage(file);
    }
    // reset so picking the same file again still fires a change
    if (fileInputReference.current) fileInputReference.current.value = '';
  };

  // One send with an attachment at a time: a second Enter during the upload would send the
  // image twice.
  const isSendingReference = React.useRef(false);

  /** Uploads and sends the staged image, if any; false when that failed. */
  const sendStagedImage = async (): Promise<boolean> => {
    if (stagedImage === undefined) return true;
    // unlike a text, an image cannot wait in the outbox: its upload has to go through first
    if (!isOnline) {
      setUploadError(noConnectionTranslation[locale]);
      return false;
    }
    setUploadError(undefined);
    const isUploaded = await uploadImage(stagedImage.file, activeThreadId);
    if (isUploaded) clearStagedImage();
    return isUploaded;
  };

  // The image goes first, then the text as its own message. The text is taken out of the
  // composer when send is pressed, so what is typed during the upload stays for the next
  // message; a failed upload puts it back next to the still-staged image.
  const sendWithAttachment = async (): Promise<void> => {
    if (stagedImage === undefined) {
      handleSendMessage();
      return;
    }
    if (isSendingReference.current) return;
    isSendingReference.current = true;
    const text = takeMessage();
    try {
      if (await sendStagedImage()) {
        if (text !== '') sendText(text);
      } else {
        restoreMessage(text);
      }
    } finally {
      isSendingReference.current = false;
    }
  };

  const fieldLength = isEditing ? edit.text.length : messageLength;
  const isTooLong = fieldLength > CHAT_MESSAGE_MAX_LENGTH;
  const isNearLimit = fieldLength > CHAT_MESSAGE_MAX_LENGTH * 0.8;

  const handleSplitAndSend = async (): Promise<void> => {
    if (isSendingReference.current) return;
    isSendingReference.current = true;
    const message = takeMessage();
    try {
      if (!(await sendStagedImage())) {
        restoreMessage(message);
        return;
      }
      sendInChunks(message);
    } finally {
      isSendingReference.current = false;
    }
  };

  const sendInChunks = (message: string): void => {
    const chunks: string[] = [];

    // Split message into chunks of CHAT_MESSAGE_MAX_LENGTH, trying to break at word boundaries
    let remaining = message;
    while (remaining.length > 0) {
      if (remaining.length <= CHAT_MESSAGE_MAX_LENGTH) {
        chunks.push(remaining);
        break;
      }

      // Try to find a good break point (space, newline) near the limit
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

      // Limit to 5 messages max
      if (chunks.length >= 5) {
        if (remaining.length > 0) {
          const lastChunkIndex = chunks.length - 1;
          const lastChunk = chunks[lastChunkIndex];
          if (lastChunk !== undefined) {
            chunks[lastChunkIndex] = lastChunk + ' ' + remaining;
          }
        }
        break;
      }
    }

    // Send each chunk
    for (const chunk of chunks) {
      sendMessageMutation.mutate({
        chatId,
        content: chunk.trim(),
        timestamp: new Date(),
        parentId: activeThreadId,
        messageId: generateMessageId(),
      });
    }
  };

  // whether anybody may write here is known only once the chat is
  if (chatDetails === undefined) return <ComposerSkeleton />;

  const cannotWriteAsGuest = isGuest && !isAllowedGuestThreadReplies;
  if (cannotWriteAsGuest && chatDetails.type === ChatType.ANNOUNCEMENT) {
    return <AnnouncementComposerNotice locale={locale} />;
  }

  // before the guest's notice and the switched-off messaging: neither is why nobody writes here
  if (chatDetails.archivedAt !== null || chatDetails.status === ChatStatus.CLOSED) {
    // red belongs to Notfall, so only the closed emergency chat keeps it
    const isClosedEmergency =
      chatDetails.type === ChatType.EMERGENCY && chatDetails.status === ChatStatus.CLOSED;
    return (
      <ComposerNotice
        icon={Lock}
        text={(isClosedEmergency ? emergencyLockedText : chatClosedText)[locale]}
        isEmergency={isClosedEmergency}
        action={<HideClosedChatButton chat={chatDetails} locale={locale} />}
      />
    );
  }

  if (cannotWriteAsGuest) {
    const isProgrammeBlock =
      chatDetails.type === ChatType.COURSE_GROUP && chatDetails.courseType !== 'SHIFT';
    return (
      <ComposerNotice
        icon={Lock}
        text={(isProgrammeBlock ? onlyOrganisersWriteText : isGuestMessage)[locale]}
      />
    );
  }

  // for all chats or in this one alone; either way the chat itself is still open
  if (isGlobalMessagingDisabled || !canSendMessagesInChat) {
    return <ComposerNotice icon={MessageSquareOff} text={messagingDisabledText[locale]} />;
  }

  // until the details arrive that turn the composer into the notice above
  const localizedError =
    sendError?.isChatClosed === true && chatDetails.type === ChatType.EMERGENCY
      ? emergencyLockedText[locale]
      : sendError?.text;
  let placeholder = messagePlaceholder[locale];
  if (activeThreadId !== undefined) {
    placeholder = threadReplyPlaceholder[locale];
    if (chatDetails.type === 'FORUM') placeholder = commentPlaceholder[locale];
    if (chatDetails.type === 'FORUM_CONVERSATION') placeholder = conversationPlaceholder[locale];
  } else if (chatDetails.name !== '')
    placeholder = messageToPlaceholder[locale].replace('{name}', chatDetails.name);

  return (
    <div className="group flex flex-col gap-2">
      {/* Error message when sending fails */}
      {localizedError !== undefined && (
        <div
          className="bg-danger-soft text-danger-text rounded-[12px] px-3 py-2 text-sm font-semibold"
          role="alert"
        >
          {localizedError}
        </div>
      )}

      {isEditing && edit.editError !== undefined && (
        <div
          className="bg-danger-soft text-danger-text rounded-[12px] px-3 py-2 text-sm font-semibold"
          role="alert"
        >
          {edit.editError}
        </div>
      )}

      {/* Quote Preview */}
      {!isEditing && quotedMessageId !== undefined && quotedMessageId !== '' && (
        <QuotedMessagePreview messageId={quotedMessageId} onCancel={cancelQuote} />
      )}

      {edit.editingMessage !== undefined && (
        <EditingMessageBar
          text={edit.editingMessage.text}
          offlineHint={edit.isOnline ? undefined : editOfflineHintText[locale]}
          onCancel={edit.cancelEdit}
          locale={locale}
        />
      )}

      {/* Character count warning */}
      {isNearLimit && (
        <div
          className={cn(
            'px-2 text-right text-xs',
            // a count while it fits, an error once it does not
            isTooLong ? 'text-danger-text font-semibold' : 'text-green-700',
          )}
        >
          {fieldLength}/{CHAT_MESSAGE_MAX_LENGTH}
          {isTooLong && ` - ${messageTooLongText[locale]}`}
        </div>
      )}

      {/* The field has the frame of every form field in field.ts; the send button stands
          beside it, at the foot of its last line however tall the field grows. A single line of
          text inside the 1px border is 42px, so field and button are both 44px high. */}
      <div className="flex items-end gap-2">
        <div className={cn(formFieldClassName, 'flex-1 flex-col items-stretch')}>
          {/* Staged attachment sits above the text it will be sent with */}
          {/* an edit changes the text only; the staged image waits for the next message */}
          {stagedImage !== undefined && !isEditing && (
            <div className="flex items-end gap-3 px-3 pt-3">
              {/* a reason over several lines must not squeeze the thumbnail */}
              <div className="relative shrink-0">
                {brokenPreviewUrl === stagedImage.previewUrl ? (
                  <div
                    className={cn(
                      'ring-line bg-quiet flex h-20 w-20 items-center justify-center rounded-xl text-green-700 ring-1',
                      isUploading && 'opacity-60',
                      hasUploadFailed && 'ring-danger ring-2',
                    )}
                  >
                    <ImageIcon className="h-7 w-7" aria-hidden="true" />
                  </div>
                ) : (
                  <img
                    src={stagedImage.previewUrl}
                    alt=""
                    onError={() => setBrokenPreviewUrl(stagedImage.previewUrl)}
                    className={cn(
                      'ring-line h-20 w-20 rounded-xl object-cover ring-1',
                      isUploading && 'opacity-60',
                      hasUploadFailed && 'ring-danger ring-2',
                    )}
                  />
                )}
                <button
                  type="button"
                  onClick={() => {
                    setUploadError(undefined);
                    clearStagedImage();
                  }}
                  disabled={isUploading}
                  aria-label={removeAttachmentText[locale]}
                  className="group absolute -top-3.5 -right-3.5 flex h-11 w-11 cursor-pointer items-center justify-center focus-visible:outline-none"
                >
                  <span className="bg-heading group-focus-visible:focus-ring flex h-6 w-6 items-center justify-center rounded-full text-white ring-2 ring-white">
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </button>
              </div>
              {hasUploadFailed && (
                <span className="text-danger-text pb-1 text-xs font-semibold" role="alert">
                  {uploadError}
                </span>
              )}
            </div>
          )}
          <div className="flex items-end">
            {canUploadPictures && !isEditing && (
              <div>
                <input
                  type="file"
                  ref={fileInputReference}
                  className="hidden"
                  accept="image/*"
                  onChange={handleFileSelect}
                />
                <button
                  type="button"
                  onClick={() => fileInputReference.current?.click()}
                  aria-label={attachImageText[locale]}
                  className="focus-visible:focus-surface flex h-[42px] w-[42px] shrink-0 cursor-pointer items-center justify-center rounded-[11px] text-green-700 hover:text-green-900"
                >
                  <Paperclip className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            )}
            <textarea
              {...textareaProps}
              {...(isEditing && { value: edit.text, onChange: edit.onChange })}
              onKeyDown={(event) => {
                if (isEditing && event.key === 'Escape') {
                  event.preventDefault();
                  edit.cancelEdit();
                  return;
                }
                // only with a mouse or trackpad: a phone keyboard has no Shift+Enter, so there
                // Enter writes a new line and the send button sends
                const hasFinePointer = globalThis.matchMedia('(pointer: fine)').matches;
                if (event.key === 'Enter' && !event.shiftKey && hasFinePointer) {
                  event.preventDefault();
                  if (isEditing) edit.submitEdit();
                  else void sendWithAttachment();
                }
              }}
              placeholder={placeholder}
              // px, not rem: the root font is larger on desktop, and the line has to match the
              // button, which is 44px everywhere
              className={cn(
                'block min-w-0 flex-1 resize-none [scrollbar-width:thin] border-0 bg-transparent py-[9px] pr-[14px] text-[16px] leading-[24px] text-green-900 outline-hidden placeholder:truncate placeholder:text-green-500',
                canUploadPictures && !isEditing ? 'pl-0' : 'pl-[14px]',
              )}
              rows={1}
              // five lines, then the textarea scrolls instead of eating the conversation
              style={{ minHeight: '42px', maxHeight: '138px' }}
              aria-label={placeholder}
            />
          </div>
        </div>

        {/* too long, empty or offline: a change cannot be saved, and the count or the bar
            says why */}
        {isEditing && (
          <Button
            onClick={edit.submitEdit}
            variant="primary"
            aria-label={saveEditText[locale]}
            className="disabled:bg-quiet h-[44px] w-[44px] shrink-0 rounded-[12px] p-0 disabled:text-green-500 disabled:opacity-100 [&_svg]:size-5"
            disabled={!edit.canSubmit}
          >
            <Check aria-hidden="true" />
          </Button>
        )}
        {!isEditing && isTooLong && (
          // the one way on from a message that is too long, so it takes the send button's place
          <Button
            onClick={() => void handleSplitAndSend()}
            variant="primary"
            className="h-[44px] shrink-0 rounded-[12px] px-4 text-[15px]"
          >
            {splitAndSendText[locale]}
          </Button>
        )}
        {!isEditing && !isTooLong && (
          <Button
            onClick={() => void sendWithAttachment()}
            variant="primary"
            aria-label={sendLabel[locale]}
            className="disabled:bg-quiet h-[44px] w-[44px] shrink-0 rounded-[12px] p-0 disabled:text-green-500 disabled:opacity-100 [&_svg]:size-5"
            disabled={stagedImage === undefined ? isSendButtonDisabled : isUploading}
          >
            <Send aria-hidden="true" />
          </Button>
        )}
      </div>

      {/* keyboard hint only where there is a keyboard, and only while typing; its line is kept
          when hidden, so focusing the field does not push the conversation up */}
      <p className="invisible hidden px-4 text-[11px] text-green-500 pointer-fine:block pointer-fine:group-focus-within:visible">
        {enterToSendHint[locale]}
      </p>
    </div>
  );
};
/** Where the composer would be in an announcement channel, also in its live preview. */
export const AnnouncementComposerNotice: React.FC<{ locale: Locale }> = ({ locale }) => (
  <ComposerNotice icon={Megaphone} text={isAnnouncementChannelMessage[locale]} />
);

/**
 * Why the composer is not there: a neutral notice with an icon, red only in a locked Notfall chat.
 */
const ComposerNotice: React.FC<{
  icon: LucideIcon;
  text: string;
  isEmergency?: boolean;
  /** what the user can do about it, at the end of the notice */
  action?: React.ReactNode;
}> = ({ icon: Icon, text, isEmergency = false, action }) => (
  <div
    className={cn(
      'flex w-full items-center rounded-[14px] text-balance',
      // beside a button a phone leaves the text little room, and this keeps it to two lines
      action === undefined
        ? 'gap-3 px-4 py-3 text-sm'
        : 'gap-2.5 px-3 py-2.5 text-[13px] leading-[18px]',
      isEmergency ? 'bg-red-50 text-red-700' : 'bg-quiet text-green-700',
    )}
    data-allow-red={isEmergency ? '' : undefined}
  >
    <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
    <span className="min-w-0 flex-1">{text}</span>
    {action}
  </div>
);

/**
 * Takes a closed chat, which only takes up room now, out of the user's own list. Nothing for a
 * chat that is hidden already, or outside the chat layout, where no list offers the undo.
 */
const HideClosedChatButton: React.FC<{ chat: ChatDetails; locale: Locale }> = ({
  chat,
  locale,
}) => {
  const hiding = useOptionalHideChatContext();
  const canHide = canHideChat({
    chatType: chat.type,
    status: chat.status,
    isArchived: isChatArchived(chat),
  });
  if (hiding === undefined || !canHide || chat.isHidden === true) return <></>;

  return (
    <Button
      variant="outlined"
      size="touch"
      className="min-h-11 shrink-0 px-3"
      onClick={() => hiding.hideChat(chat.id)}
    >
      {hideText[locale]}
    </Button>
  );
};

/**
 * Above the composer while it changes a message: what is being changed, the text as it was,
 * and the way back to writing a new message.
 */
const EditingMessageBar: React.FC<{
  text: string;
  /** why the change cannot be saved right now */
  offlineHint: string | undefined;
  onCancel: () => void;
  locale: Locale;
}> = ({ text, offlineHint, onCancel, locale }) => (
  <div className="bg-quiet flex items-center gap-3 rounded-[12px] py-1 pr-0.5 pl-3">
    <Pencil className="h-5 w-5 shrink-0 text-green-700" aria-hidden="true" />
    <div className="flex min-w-0 flex-1 flex-col">
      <span className="truncate text-[13px] font-semibold text-green-900">
        {editingMessageText[locale]}
      </span>
      <span className="truncate text-[13px] text-green-700">{text}</span>
      {offlineHint !== undefined && (
        <span className="text-[13px] text-green-700" role="status">
          {offlineHint}
        </span>
      )}
    </div>
    <button
      type="button"
      onClick={onCancel}
      aria-label={cancelEditText[locale]}
      className="focus-visible:focus-surface hover:bg-chip flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-green-700"
    >
      <X className="h-5 w-5" aria-hidden="true" />
    </button>
  </div>
);

/**
 * What the next message answers, above the composer: whom, a line of what they wrote, and a way
 * to drop it.
 */
const QuotedMessagePreview: React.FC<{
  messageId: string;
  onCancel: () => void;
}> = ({ messageId, onCancel }) => {
  const trpc = useTRPC();
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const { data: message, isLoading } = useQuery(trpc.chat.getMessage.queryOptions({ messageId }));
  const { data: currentUser } = useQuery(trpc.chat.user.queryOptions({}));

  // the quoted message as the chat list and the bubble name it, an image as "Bild" behind its icon
  const getSnippet = (): QuotedMessageDescription => {
    if (isLoading) return { text: '…' };
    if (!message) return { text: messageNotFoundText[locale] };
    if (isMessageDeleted(message)) return { text: deletedQuoteText[locale] };
    const quoted = describeQuotedMessage(message.messagePayload, locale);
    return { ...quoted, text: quoted.text === '' ? '…' : quoted.text };
  };

  let title = replyingText[locale];
  if (message !== undefined && message.senderId === currentUser) {
    title = replyingToYourselfText[locale];
  } else if (message?.senderName !== undefined && message.senderName !== '') {
    title = replyingToText[locale].replace('{name}', splitDisplayName(message.senderName).primary);
  }

  return (
    <div className="flex items-center gap-3 py-1 pr-0.5 pl-1">
      <MessageQuote
        title={title}
        quoted={getSnippet()}
        locale={locale}
        isDeleted={message !== undefined && isMessageDeleted(message)}
        isCompact
      />
      <button
        type="button"
        onClick={onCancel}
        aria-label={cancelQuoteText[locale]}
        className="focus-visible:focus-surface hover:bg-chip flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-green-700"
      >
        <X className="h-5 w-5" aria-hidden="true" />
      </button>
    </div>
  );
};
