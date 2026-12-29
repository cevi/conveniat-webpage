'use client';

import { EntryEditor } from '@/features/concepts/components/composer';
import { useConcept } from '@/features/concepts/components/concept-context';
import { mutedClassName, textButtonClassName } from '@/features/concepts/components/concept-styles';
import { InlineText } from '@/features/concepts/components/rich-text';
import { conceptErrorTexts } from '@/features/concepts/error-texts';
import { useDeleteEntry } from '@/features/concepts/hooks/use-concept-feedback';
import { conceptText, entryAuthor, formatConceptTime } from '@/features/concepts/texts';
import type { ConceptEntry } from '@/features/concepts/types';
import { entryDraft } from '@/features/concepts/utils/draft-store';
import { linkedText } from '@/features/concepts/utils/linked-text';
import { cn } from '@/utils/tailwindcss-override';
import { userErrorMessage } from '@/utils/user-error-message';
import type React from 'react';
import { useState } from 'react';

/** Changes and deletes an own entry; deleting asks first, as nobody can bring it back. */
const OwnEntryActions: React.FC<{ entry: ConceptEntry }> = ({ entry }) => {
  const { page, drafts } = useConcept();
  const { slug, locale } = page;
  const [isAsking, setIsAsking] = useState(false);
  const remove = useDeleteEntry(slug);

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-[14px]">
        {isAsking ? (
          <>
            <span className={mutedClassName}>{conceptText('removeConfirm', locale)}</span>
            <button
              type="button"
              className={cn(textButtonClassName, 'text-danger-text')}
              disabled={remove.isPending}
              onClick={() => remove.mutate({ slug, id: entry.id })}
            >
              {conceptText('remove', locale)}
            </button>
            <button
              type="button"
              className={cn(textButtonClassName, 'text-[#53655b]')}
              disabled={remove.isPending}
              onClick={() => setIsAsking(false)}
            >
              {conceptText('cancel', locale)}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className={cn(textButtonClassName, 'text-[#53655b]')}
              onClick={() => drafts.open(entryDraft(entry.id), entry.text)}
            >
              {conceptText('edit', locale)}
            </button>
            <button
              type="button"
              className={cn(textButtonClassName, 'text-[#53655b]')}
              onClick={() => setIsAsking(true)}
            >
              {conceptText('remove', locale)}
            </button>
          </>
        )}
      </div>
      {remove.error !== null && (
        <p role="alert" className="text-danger-text text-[14px]">
          {userErrorMessage(remove.error, locale, conceptErrorTexts)}
        </p>
      )}
    </>
  );
};

/** What people wrote about one question or one spot, the oldest first. */
export const EntryThread: React.FC<{ entries: ConceptEntry[] }> = ({ entries }) => {
  const { page, drafts } = useConcept();
  const { locale, isReadOnly } = page;
  return entries.map((entry) =>
    entry.isDeleted === true ? (
      <p key={entry.id} className={cn(mutedClassName, 'my-[6px] italic')}>
        {conceptText('entryDeleted', locale)}
      </p>
    ) : (
      <article key={entry.id} className="my-[6px]">
        <p className="[overflow-wrap:anywhere]">
          <b className="font-bold">{entryAuthor(entry, locale)}</b>
          {entry.isGuest && (
            <span className="bg-chip ml-[6px] inline-block rounded-[5px] px-[6px] text-[12px] leading-[18px] font-semibold">
              {conceptText('guest', locale)}
            </span>
          )}{' '}
          <span className={cn(mutedClassName, 'whitespace-nowrap')}>
            <time dateTime={entry.at}>{formatConceptTime(entry.at, locale)}</time>
            {entry.isEdited && `, ${conceptText('edited', locale)}`}
          </span>
        </p>
        {entry.isOwn && drafts.texts[entryDraft(entry.id)] !== undefined ? (
          <EntryEditor entry={entry} />
        ) : (
          <>
            <p className="[overflow-wrap:anywhere] whitespace-pre-wrap">
              <InlineText nodes={linkedText(entry.text)} />
            </p>
            {entry.isOwn && !isReadOnly && <OwnEntryActions entry={entry} />}
          </>
        )}
      </article>
    ),
  );
};
