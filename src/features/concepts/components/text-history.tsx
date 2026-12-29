'use client';

import type { ShownPast } from '@/features/concepts/components/concept-context';
import { useConcept } from '@/features/concepts/components/concept-context';
import {
  labelClassNames,
  textButtonClassName,
} from '@/features/concepts/components/concept-styles';
import { conceptText, entryAuthor, formatConceptTime } from '@/features/concepts/texts';
import type { ConceptTextChanger } from '@/features/concepts/types';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { PencilLine } from 'lucide-react';
import type React from 'react';

const changedText = (change: ConceptTextChanger, locale: Locale): string => {
  const { by, at, isViaClaude, isWriting, isOwn } = change;
  const name =
    by === undefined ? conceptText('somebody', locale) : entryAuthor({ by, isViaClaude }, locale);
  if (isWriting && !isOwn) return conceptText('isWriting', locale, { name });
  const date = formatConceptTime(at, locale);
  return by === undefined
    ? conceptText('textChangedAt', locale, { date })
    : conceptText('textChanged', locale, { name, date });
};

/** What can be done with a topic of an old state. */
const PastTopicActions: React.FC<{ topicKey: string; past: ShownPast }> = ({ topicKey, past }) => {
  const { locale } = useConcept().page;
  const { stop, isLatest, restorable, undoable, ask } = past;
  const change = stop.changes.find(({ id, topic }) => topic === topicKey && undoable.includes(id));
  const isRestorable = !isLatest && restorable.topics.includes(topicKey);
  if (change === undefined && !isRestorable) return;
  const className = cn(textButtonClassName, labelClassNames.question);
  return (
    <div data-label className="mb-[10px] flex flex-wrap items-center gap-x-[16px]">
      {isRestorable && (
        <button
          type="button"
          className={className}
          onClick={() => ask({ kind: 'topic', topic: topicKey })}
        >
          {conceptText('restoreTopic', locale)}
        </button>
      )}
      {change !== undefined && (
        <button
          type="button"
          className={className}
          onClick={() => ask({ kind: 'undo', ...change })}
        >
          {conceptText('undoChange', locale)}
        </button>
      )}
    </div>
  );
};

/** Who changed the text of a topic last, or is at it, and the way to its history. */
export const TextHistory: React.FC<{ topicKey: string }> = ({ topicKey }) => {
  const { page, feedback, editor, past, openHistory } = useConcept();
  const { locale, isReadOnly } = page;
  if (past !== undefined) return <PastTopicActions topicKey={topicKey} past={past} />;
  const change = feedback.textChanges[topicKey];
  if (change === undefined || isReadOnly) return;
  return (
    <p
      data-label
      className={cn(
        labelClassNames.reader,
        'mb-[10px] flex flex-wrap items-center gap-x-[8px] text-[13.5px]',
      )}
    >
      <span role="status">
        <PencilLine aria-hidden="true" className="mr-[8px] inline h-[14px] w-[14px] align-[-2px]" />
        {changedText(change, locale)}
      </span>
      {!editor.isOn && (
        <button
          type="button"
          className={cn(textButtonClassName, 'text-[13.5px]')}
          onClick={() => openHistory(topicKey)}
        >
          {conceptText('history', locale)}
        </button>
      )}
    </p>
  );
};
