import { Button } from '@/components/ui/buttons/button';
import { fieldInputClassName, formFieldClassName } from '@/components/ui/field';
import { useUpdateChatMutation } from '@/features/chat/hooks/use-update-chat-mutation';
import {
  CHAT_NAME_MAX_LENGTH,
  CHAT_NAME_MIN_LENGTH,
  chatNameProblem,
} from '@/features/chat/limits';
import { chatErrorTexts } from '@/lib/chat-error-texts';
import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { userErrorMessage } from '@/utils/user-error-message';
import { Loader2, Pencil } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';

interface ChatNameSectionProperties {
  chatId: string;
  /** The group's icon or the other person's avatar, above the name. */
  avatar: React.ReactNode;
  currentName: string;
  /** e.g. "Gruppe · erstellt von dir", under the name */
  meta: string;
  description?: string | null | undefined;
  /** Whether the pencil is shown, see `ChatDetails`. */
  canRename: boolean;
  locale: Locale;
}

const chatNameText: StaticTranslationString = {
  de: 'Chat-Name',
  en: 'Chat name',
  fr: 'Nom du chat',
};

const chatNamePlaceholder: StaticTranslationString = {
  de: 'Chat-Namen eingeben',
  en: 'Enter chat name',
  fr: 'Saisis le nom du chat',
};

const editNameText: StaticTranslationString = {
  de: 'Namen ändern',
  en: 'Edit name',
  fr: 'Modifier le nom',
};

const saveText: StaticTranslationString = {
  de: 'Speichern',
  en: 'Save',
  fr: 'Enregistrer',
};

const savingText: StaticTranslationString = {
  de: 'Wird gespeichert …',
  en: 'Saving …',
  fr: 'Enregistrement …',
};

const renameFailedText: StaticTranslationString = {
  de: 'Der Name konnte nicht gespeichert werden. Versuche es nochmals.',
  en: 'The name could not be saved. Please try again.',
  fr: 'Le nom n’a pas pu être enregistré. Réessaie.',
};

const cancelText: StaticTranslationString = {
  de: 'Abbrechen',
  en: 'Cancel',
  fr: 'Annuler',
};

const validationMessages = {
  emptyName: {
    de: 'Chat-Name darf nicht leer sein',
    en: 'Chat name cannot be empty',
    fr: 'Le nom du chat ne peut pas être vide',
  },
  tooShort: {
    de: `Chat-Name muss mindestens ${CHAT_NAME_MIN_LENGTH} Zeichen haben`,
    en: `Chat name must be at least ${CHAT_NAME_MIN_LENGTH} characters`,
    fr: `Le nom du chat doit contenir au moins ${CHAT_NAME_MIN_LENGTH} caractères`,
  },
  tooLong: {
    de: `Chat-Name darf höchstens ${CHAT_NAME_MAX_LENGTH} Zeichen haben`,
    en: `Chat name can have at most ${CHAT_NAME_MAX_LENGTH} characters`,
    fr: `Le nom du chat peut contenir au plus ${CHAT_NAME_MAX_LENGTH} caractères`,
  },
} satisfies Record<string, StaticTranslationString>;

const validateChatName = (name: string, locale: Locale): string => {
  if (name.trim().length === 0) return validationMessages.emptyName[locale];
  const problem = chatNameProblem(name);
  return problem === undefined ? '' : validationMessages[problem][locale];
};

/**
 * The head of the chat details: who or what the chat is, its name with the pencil to rename
 * it in place, what kind of chat it is and who made it, and its description. The rename stays
 * open with the typed name until the server has it, so a failed save loses nothing.
 */
export const ChatNameSection: React.FC<ChatNameSectionProperties> = ({
  chatId,
  avatar,
  currentName,
  meta,
  description,
  canRename,
  locale,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(currentName);
  // the rule is only shown once a save broke it, or once the name runs too long
  const [hasTriedToSave, setHasTriedToSave] = useState(false);
  const rename = useUpdateChatMutation();
  const isSaving = rename.isPending;

  const validationError = validateChatName(name, locale);
  const isTooLong = chatNameProblem(name) === 'tooLong';
  const shownError = hasTriedToSave || isTooLong ? validationError : '';

  const stopEditing = (): void => {
    setName(currentName);
    setIsEditing(false);
    setHasTriedToSave(false);
    rename.reset();
  };

  const handleSave = (): void => {
    if (validationError !== '') {
      setHasTriedToSave(true);
      return;
    }
    if (name.trim() === currentName) {
      stopEditing();
      return;
    }
    rename.mutate({ chatUuid: chatId, newName: name.trim() }, { onSuccess: stopEditing });
  };

  return (
    <section className="flex flex-col items-center text-center">
      {avatar}
      {isEditing ? (
        <div className="mt-4 w-full max-w-sm space-y-2 text-left">
          <label className={cn(formFieldClassName, shownError !== '' && 'border-danger')}>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') handleSave();
                else if (event.key === 'Escape') stopEditing();
              }}
              autoFocus
              aria-label={chatNameText[locale]}
              aria-invalid={shownError !== ''}
              aria-describedby="chat-name-hint"
              className={fieldInputClassName}
              placeholder={chatNamePlaceholder[locale]}
              disabled={isSaving}
            />
          </label>
          <p
            id="chat-name-hint"
            aria-live="polite"
            className={cn(
              'flex justify-between gap-3 text-[13px]',
              shownError === '' ? 'text-green-700' : 'text-danger-text font-semibold',
            )}
          >
            <span>{shownError}</span>
            <span className="shrink-0 tabular-nums">
              {name.trim().length}/{CHAT_NAME_MAX_LENGTH}
            </span>
          </p>
          {rename.isError && (
            <p role="alert" className="text-danger-text text-[13px] font-semibold">
              {userErrorMessage(rename.error, locale, chatErrorTexts, renameFailedText)}
            </p>
          )}
          <div className="flex justify-center gap-2 pt-1">
            <Button variant="primary" size="touch" onClick={handleSave} disabled={isSaving}>
              {isSaving && <Loader2 className="animate-spin" aria-hidden="true" />}
              {(isSaving ? savingText : saveText)[locale]}
            </Button>
            <Button variant="quiet" size="touch" onClick={stopEditing} disabled={isSaving}>
              {cancelText[locale]}
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex max-w-full items-center gap-1">
          {/* a pencil on the right only: its width on the left keeps the name centred */}
          {canRename && <span className="w-11 shrink-0" aria-hidden="true" />}
          <h2 className="font-heading text-heading min-w-0 text-[24px] leading-tight font-extrabold text-balance wrap-anywhere">
            {currentName}
          </h2>
          {canRename && (
            <button
              type="button"
              className="focus-visible:focus-surface hover:bg-quiet flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-green-700"
              onClick={() => {
                setName(currentName);
                setIsEditing(true);
              }}
              aria-label={editNameText[locale]}
            >
              <Pencil className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
      {meta !== '' && <p className="mt-1 text-[13px] text-green-700">{meta}</p>}
      {description && description.trim() !== '' && (
        <p className="mt-3 max-w-md text-[15px] leading-normal whitespace-pre-wrap text-green-900">
          {description}
        </p>
      )}
    </section>
  );
};
