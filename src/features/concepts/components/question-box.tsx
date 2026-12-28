'use client';

import { questionFeedback, useConcept } from '@/features/concepts/components/concept-context';
import {
  boxClassName,
  boxClassNames,
  boxTitleClassName,
  labelClassName,
  labelClassNames,
  readerChipClassName,
  textButtonClassName,
} from '@/features/concepts/components/concept-styles';
import { EditableText } from '@/features/concepts/components/editable-text';
import { answersNote, countText } from '@/features/concepts/components/note';
import { Blocks, InlineText } from '@/features/concepts/components/rich-text';
import { SectionHeading } from '@/features/concepts/components/section-heading';
import { SettleButton } from '@/features/concepts/components/settle-button';
import { questionAnchor } from '@/features/concepts/markdown/anchors';
import { conceptText } from '@/features/concepts/texts';
import type { ConceptQuestion } from '@/features/concepts/types';
import { questionDraft } from '@/features/concepts/utils/draft-store';
import { cn } from '@/utils/tailwindcss-override';
import { MessageSquare } from 'lucide-react';
import type React from 'react';

/** A question to the readers. Once it is "geklärt" it shrinks to its title. */
export const QuestionBox: React.FC<{ question: ConceptQuestion; topicKey: string }> = ({
  question,
  topicKey,
}) => {
  const context = useConcept();
  const { page, drafts, setOpenNote, showNote } = context;
  const { locale } = page;
  const { number, state, entries } = questionFeedback(context, question.key);
  const draftKey = questionDraft(question.key);
  const label = conceptText('question', locale, { n: number });
  const tone = state === 'closed' ? 'closed' : 'question';

  return (
    <section
      id={questionAnchor(question.key)}
      className={cn(boxClassName, boxClassNames[tone], 'my-[14px] scroll-mt-[20px]')}
    >
      <p data-label className={cn(labelClassName, labelClassNames[tone])}>
        {state === 'open' ? label : `${label}, ${conceptText(state, locale)}`}
      </p>
      <SectionHeading
        as="h3"
        anchor={questionAnchor(question.key)}
        title={question.title}
        className={boxTitleClassName}
      >
        <EditableText topicKey={topicKey} source={question.titleSource} kind="line">
          {question.titleChange === undefined ? (
            question.title
          ) : (
            <InlineText nodes={question.titleChange} />
          )}
        </EditableText>
      </SectionHeading>
      {state === 'closed' ? (
        <>
          <details>
            <summary
              className={cn(
                labelClassNames.closed,
                'min-h-[44px] cursor-pointer py-[4px] text-[14px] leading-[36px] font-semibold sm:min-h-0 sm:leading-normal',
              )}
            >
              {conceptText('showQuestion', locale)}
            </summary>
            <Blocks blocks={question.children} topicKey={topicKey} />
          </details>
          <SettleButton target={{ kind: 'question', key: question.key }} isClosed />
        </>
      ) : (
        <>
          <Blocks blocks={question.children} topicKey={topicKey} />
          {entries.length === 0 && !page.isReadOnly && drafts.texts[draftKey] === undefined && (
            <button
              type="button"
              className={cn(textButtonClassName, labelClassNames.reader)}
              onClick={() => {
                setOpenNote(answersNote(question.key));
                drafts.open(draftKey);
              }}
            >
              {conceptText('answer', locale)}
            </button>
          )}
        </>
      )}
      {entries.length > 0 && (
        <button
          type="button"
          className={cn(readerChipClassName, 'mt-[4px] font-semibold max-sm:min-h-[44px]')}
          onClick={() => showNote(answersNote(question.key))}
        >
          <MessageSquare aria-hidden="true" className="h-[14px] w-[14px] shrink-0" />
          {countText(['oneAnswer', 'manyAnswers'], entries.length, locale)}
        </button>
      )}
    </section>
  );
};
