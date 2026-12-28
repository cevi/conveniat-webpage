'use client';

import { Button } from '@/components/ui/buttons/button';
import { textInputClassName } from '@/components/ui/field';
import { useConcept } from '@/features/concepts/components/concept-context';
import { mutedClassName, textButtonClassName } from '@/features/concepts/components/concept-styles';
import { GuestNameForm } from '@/features/concepts/components/guest-name-form';
import { MAX_ENTRY_LENGTH } from '@/features/concepts/constants';
import { conceptErrorTexts } from '@/features/concepts/error-texts';
import { useCreateEntry, useUpdateEntry } from '@/features/concepts/hooks/use-concept-feedback';
import { draftFieldId } from '@/features/concepts/hooks/use-drafts';
import type { GuestName } from '@/features/concepts/hooks/use-guest-name';
import { useGuestName } from '@/features/concepts/hooks/use-guest-name';
import { conceptText } from '@/features/concepts/texts';
import type { ConceptEntry } from '@/features/concepts/types';
import { entryDraft } from '@/features/concepts/utils/draft-store';
import type { RouterInputs } from '@/trpc/client';
import { formatUserFullName } from '@/utils/format-user-name';
import { cn } from '@/utils/tailwindcss-override';
import { userErrorMessage } from '@/utils/user-error-message';
import type React from 'react';
import { useState } from 'react';
import { flushSync } from 'react-dom';

/** A field for a text with its buttons. What is typed stays until it is sent or discarded. */
const TextComposer: React.FC<{
  draftKey: string;
  label: string;
  submitLabel: string;
  cancelLabel: string;
  isPending: boolean;
  error: unknown;
  onSubmit: (text: string) => void;
}> = ({ draftKey, label, submitLabel, cancelLabel, isPending, error, onSubmit }) => {
  const { page, drafts } = useConcept();
  const text = drafts.texts[draftKey] ?? '';
  return (
    <form
      className="mt-[10px]"
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim() !== '' && !isPending) onSubmit(text.trim());
      }}
    >
      <textarea
        id={draftFieldId(draftKey)}
        aria-label={label}
        placeholder={label}
        value={text}
        maxLength={MAX_ENTRY_LENGTH}
        // a text that is on its way cannot change any more
        readOnly={isPending}
        onChange={(event) => drafts.type(draftKey, event.target.value)}
        className={cn(textInputClassName, 'field-sizing-content max-h-[420px] min-h-[74px]')}
      />
      {error !== null && error !== undefined && (
        <p role="alert" className="text-danger-text mt-[8px] text-[14px]">
          {userErrorMessage(error, page.locale, conceptErrorTexts)}
        </p>
      )}
      <div className="mt-[8px] flex flex-wrap items-center gap-x-[14px] gap-y-[4px]">
        <Button
          type="submit"
          variant="primary"
          size="touch"
          className="h-[44px] sm:h-[38px]"
          disabled={isPending || text.trim() === ''}
        >
          {submitLabel}
        </Button>
        <button
          type="button"
          className={cn(textButtonClassName, 'text-[#53655b]')}
          disabled={isPending}
          onClick={() => drafts.close(draftKey)}
        >
          {cancelLabel}
        </button>
      </div>
    </form>
  );
};

type Target = RouterInputs['concept']['createEntry']['target'];

/** Writes an answer or a comment; a guest says who they are first. */
export const EntryComposer: React.FC<{ draftKey: string; target: Target; label: string }> = ({
  draftKey,
  target,
  label,
}) => {
  const { page, drafts } = useConcept();
  const { slug, locale, viewer } = page;
  const create = useCreateEntry(slug);
  const { name, save } = useGuestName();
  const [isChangingName, setIsChangingName] = useState(false);
  const isGuest = viewer.kind === 'guest';
  const asksForName = isGuest && (name === undefined || isChangingName);

  const send = (text: string): void => {
    create.mutate(
      { slug, target, text, ...(isGuest && name !== undefined ? { guest: name } : {}) },
      { onSuccess: () => drafts.close(draftKey) },
    );
  };
  const saveName = (next: GuestName): void => {
    flushSync(() => {
      save(next);
      setIsChangingName(false);
    });
    // on to the text
    drafts.open(draftKey);
  };

  if (asksForName) {
    return (
      <GuestNameForm
        name={name}
        firstFieldId={draftFieldId(draftKey)}
        onSave={saveName}
        onCancel={() => (name === undefined ? drafts.close(draftKey) : setIsChangingName(false))}
      />
    );
  }
  return (
    <>
      {isGuest && name !== undefined && (
        <p className={cn(mutedClassName, 'mt-[8px] [overflow-wrap:anywhere]')}>
          {conceptText('writingAs', locale, {
            name: formatUserFullName(`${name.firstName} ${name.lastName}`, name.ceviName),
          })}{' '}
          <button
            type="button"
            className={cn(textButtonClassName, 'text-[13.5px]')}
            onClick={() => setIsChangingName(true)}
          >
            {conceptText('changeName', locale)}
          </button>
        </p>
      )}
      <TextComposer
        draftKey={draftKey}
        label={label}
        submitLabel={conceptText('send', locale)}
        cancelLabel={conceptText('discard', locale)}
        isPending={create.isPending}
        error={create.error}
        onSubmit={send}
      />
    </>
  );
};

/** Changes the text of an own entry. */
export const EntryEditor: React.FC<{ entry: ConceptEntry }> = ({ entry }) => {
  const { page, drafts } = useConcept();
  const update = useUpdateEntry(page.slug);
  const draftKey = entryDraft(entry.id);
  return (
    <TextComposer
      draftKey={draftKey}
      label={conceptText('edit', page.locale)}
      submitLabel={conceptText('save', page.locale)}
      cancelLabel={conceptText('cancel', page.locale)}
      isPending={update.isPending}
      error={update.error}
      onSubmit={(text) =>
        update.mutate(
          { slug: page.slug, id: entry.id, text },
          { onSuccess: () => drafts.close(draftKey) },
        )
      }
    />
  );
};
