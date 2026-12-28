'use client';

import { useConcept } from '@/features/concepts/components/concept-context';
import {
  labelClassNames,
  mutedClassName,
  readerCardClassNames,
  textButtonClassName,
} from '@/features/concepts/components/concept-styles';
import { conceptErrorTexts } from '@/features/concepts/error-texts';
import { useTextHistory, useUndoTextChange } from '@/features/concepts/hooks/use-concept-feedback';
import { readGuestName } from '@/features/concepts/hooks/use-guest-name';
import { conceptText, entryAuthor, formatConceptTime } from '@/features/concepts/texts';
import type { ConceptTextChangeEntry, ConceptTextChanger } from '@/features/concepts/types';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { userErrorMessage } from '@/utils/user-error-message';
import { PencilLine } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';

const changerName = ({ by, isViaClaude }: ConceptTextChanger, locale: Locale): string =>
  by === undefined ? conceptText('somebody', locale) : entryAuthor({ by, isViaClaude }, locale);

const changedText = (change: ConceptTextChanger, locale: Locale): string => {
  const name = changerName(change, locale);
  if (change.isWriting && !change.isOwn) return conceptText('isWriting', locale, { name });
  const date = formatConceptTime(change.at, locale);
  return change.by === undefined
    ? conceptText('textChangedAt', locale, { date })
    : conceptText('textChanged', locale, { name, date });
};

const PART_CLASS_NAMES = {
  same: '',
  added: 'bg-[#dcefe3] text-[#1f4a35] no-underline',
  removed: 'bg-[#f6e3dc] text-[#7a3b25] line-through',
} as const;

const ChangedText: React.FC<{ parts: ConceptTextChangeEntry['parts'] }> = ({ parts }) => (
  <p className="mt-[4px] text-[14px] [overflow-wrap:anywhere] whitespace-pre-wrap">
    {parts.map(({ kind, text }, index) => {
      const Tag = { same: 'span', added: 'ins', removed: 'del' }[kind] as 'span' | 'ins' | 'del';
      return (
        <Tag key={index} className={PART_CLASS_NAMES[kind]}>
          {text}
        </Tag>
      );
    })}
  </p>
);

const History: React.FC<{ topicKey: string }> = ({ topicKey }) => {
  const { slug, locale, markdowns } = useConcept().page;
  const { data, isError } = useTextHistory(slug, topicKey);
  const undo = useUndoTextChange(slug);
  if (isError) return <p className={mutedClassName}>{conceptText('historyFailed', locale)}</p>;
  if (data?.length === 0) {
    return <p className={mutedClassName}>{conceptText('historyEmpty', locale)}</p>;
  }
  return (
    <ol
      className={cn(
        'mt-[6px] max-h-[420px] overflow-y-auto rounded-[10px] border',
        readerCardClassNames.open,
      )}
    >
      {data?.map((change) => {
        const guest = readGuestName();
        return (
          <li
            key={change.id}
            className="border-b border-[#efc9dc] px-[12px] py-[10px] last:border-0"
          >
            <p className="text-[14px]">
              <b className="font-bold">{changerName(change, locale)}</b>
              {change.isGuest && ` (${conceptText('guest', locale)})`}{' '}
              <span className={mutedClassName}>{formatConceptTime(change.at, locale)}</span>
            </p>
            <ChangedText parts={change.parts} />
            {markdowns[topicKey] !== undefined && (
              <button
                type="button"
                className={cn(textButtonClassName, labelClassNames.reader)}
                disabled={undo.isPending}
                onClick={() =>
                  undo.mutate({ slug, id: change.id, ...(guest === undefined ? {} : { guest }) })
                }
              >
                {conceptText('undoChange', locale)}
              </button>
            )}
          </li>
        );
      })}
      {undo.error !== null && (
        <li role="alert" className="text-danger-text px-[12px] py-[10px] text-[14px]">
          {userErrorMessage(undo.error, locale, conceptErrorTexts)}
        </li>
      )}
    </ol>
  );
};

/** Who changed the text of a topic last, or is at it, with everything that changed before. */
export const TextHistory: React.FC<{ topicKey: string }> = ({ topicKey }) => {
  const { page, feedback } = useConcept();
  const [isOpen, setIsOpen] = useState(false);
  const { locale, isPreview } = page;
  const change = feedback.textChanges[topicKey];
  if (change === undefined || isPreview) return;
  return (
    <div data-label className="mb-[10px]">
      <p
        className={cn(
          labelClassNames.reader,
          'flex flex-wrap items-center gap-x-[8px] text-[13.5px]',
        )}
      >
        <span role="status">
          <PencilLine
            aria-hidden="true"
            className="mr-[8px] inline h-[14px] w-[14px] align-[-2px]"
          />
          {changedText(change, locale)}
        </span>
        <button
          type="button"
          aria-expanded={isOpen}
          className={cn(textButtonClassName, 'text-[13.5px]')}
          onClick={() => setIsOpen((current) => !current)}
        >
          {conceptText('history', locale)}
        </button>
      </p>
      {isOpen && <History topicKey={topicKey} />}
    </div>
  );
};
