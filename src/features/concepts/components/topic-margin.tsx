'use client';

import { pinCardId } from '@/features/concepts/components/comment-picture';
import { EntryComposer } from '@/features/concepts/components/composer';
import { questionFeedback, useConcept } from '@/features/concepts/components/concept-context';
import {
  labelClassNames,
  pinClassName,
  pinColorClassNames,
  textButtonClassName,
} from '@/features/concepts/components/concept-styles';
import { EntryThread } from '@/features/concepts/components/entry-thread';
import { SettleButton } from '@/features/concepts/components/settle-button';
import { conceptText } from '@/features/concepts/texts';
import type { ConceptPin } from '@/features/concepts/types';
import { pinDraft, questionDraft, SPOT_DRAFT } from '@/features/concepts/utils/draft-store';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

const cardLineClassNames = {
  question: 'border-l-[#003d8f]',
  pin: 'border-l-[#8a4b00]',
  closed: 'border-l-[#23704a]',
} as const;

export const MarginCard: React.FC<{
  tone: keyof typeof cardLineClassNames;
  id?: string;
  children: React.ReactNode;
}> = ({ tone, id, children }) => (
  <div
    id={id}
    // a comment is focused from its number in the picture
    tabIndex={id === undefined ? undefined : -1}
    className={cn(
      'rounded-[8px] border border-l-[4px] border-[#dbe3de] bg-white px-[12px] py-[10px] text-[14px] leading-[1.45] shadow-[0_1px_4px_#0001]',
      cardLineClassNames[tone],
    )}
  >
    {children}
  </div>
);

const headClassName = 'text-heading flex flex-wrap items-center gap-[7px] font-bold';

/** The answers to a question. It is there once somebody answered or is about to. */
const AnswerCard: React.FC<{ questionKey: string }> = ({ questionKey }) => {
  const context = useConcept();
  const { page, drafts } = context;
  const { locale } = page;
  const { number, state, entries } = questionFeedback(context, questionKey);
  const draftKey = questionDraft(questionKey);
  const isWriting = drafts.texts[draftKey] !== undefined && !page.isPreview;
  if (entries.length === 0 && !isWriting) return;

  const isClosed = state === 'closed';
  const target = { kind: 'question', key: questionKey } as const;
  return (
    <MarginCard tone={isClosed ? 'closed' : 'question'}>
      <p className={headClassName}>
        {conceptText('aboutQuestion', locale, { n: number })}
        {isClosed && `, ${conceptText('closed', locale)}`}
      </p>
      <EntryThread entries={entries} />
      {isWriting && (
        <EntryComposer
          draftKey={draftKey}
          target={target}
          label={conceptText('writeAnswer', locale)}
        />
      )}
      <div className="flex flex-wrap items-center gap-x-[14px]">
        {!isWriting && !isClosed && !page.isPreview && (
          <button
            type="button"
            className={cn(textButtonClassName, labelClassNames.question)}
            onClick={() => drafts.open(draftKey)}
          >
            {conceptText('answerMore', locale)}
          </button>
        )}
        {!isClosed && entries.length > 0 && <SettleButton target={target} isClosed={false} />}
      </div>
    </MarginCard>
  );
};

/** The comments on one spot of a picture. */
export const PinCard: React.FC<{ pin: ConceptPin }> = ({ pin }) => {
  const { page, drafts, showPin } = useConcept();
  const { locale } = page;
  const draftKey = pinDraft(pin.id);
  const isWriting = drafts.texts[draftKey] !== undefined && !page.isPreview;
  const isClosed = pin.closed !== undefined;
  const target = { kind: 'pin', id: pin.id } as const;
  return (
    <MarginCard tone={isClosed ? 'closed' : 'pin'} id={pinCardId(pin.id)}>
      <div className={headClassName}>
        <span className={cn(pinClassName, pinColorClassNames[isClosed ? 'closed' : 'open'])}>
          {pin.number}
        </span>
        <button
          type="button"
          className={cn(textButtonClassName, labelClassNames.question)}
          onClick={() => showPin(pin)}
        >
          {conceptText('toPicture', locale)}
        </button>
        {isClosed && (
          <span className={labelClassNames.closed}>{conceptText('closed', locale)}</span>
        )}
      </div>
      <EntryThread entries={pin.entries} />
      {isWriting && (
        <EntryComposer
          draftKey={draftKey}
          target={target}
          label={conceptText('writeComment', locale)}
        />
      )}
      <div className="flex flex-wrap items-center gap-x-[14px]">
        {!isWriting && !isClosed && !page.isPreview && (
          <button
            type="button"
            className={cn(textButtonClassName, labelClassNames.question)}
            onClick={() => drafts.open(draftKey)}
          >
            {conceptText('answer', locale)}
          </button>
        )}
        <SettleButton target={target} isClosed={isClosed} />
      </div>
    </MarginCard>
  );
};

/** The comment somebody is writing on a spot nobody commented on yet. */
const SpotCard: React.FC = () => {
  const { page, drafts } = useConcept();
  const { locale } = page;
  if (drafts.spot === undefined) return;
  return (
    <MarginCard tone="pin">
      <p className={headClassName}>
        <span className={cn(pinClassName, pinColorClassNames.open)} aria-hidden="true">
          +
        </span>
        {conceptText('newPin', locale)}
      </p>
      <EntryComposer
        draftKey={SPOT_DRAFT}
        target={{ kind: 'spot', ...drafts.spot }}
        label={conceptText('writeComment', locale)}
      />
    </MarginCard>
  );
};

/** What people wrote about a topic: the comments on its pictures, then the answers. */
export const TopicMargin: React.FC<{
  topicKey: string;
  topicTitle: string;
  questionKeys: string[];
}> = ({ topicKey, topicTitle, questionKeys }) => {
  const { page, feedback, drafts } = useConcept();
  const pictures = page.pictures.filter((picture) => picture.topicKey === topicKey);
  const pins = pictures.flatMap(({ key }) =>
    feedback.pins.filter(({ picture }) => picture === key),
  );
  const isSpotHere =
    !page.isPreview &&
    drafts.texts[SPOT_DRAFT] !== undefined &&
    pictures.some(({ key }) => key === drafts.spot?.picture);

  return (
    <aside
      aria-label={conceptText('comments', page.locale, { topic: topicTitle })}
      className="grid min-w-0 gap-[10px]"
    >
      {pins.map((pin) => (
        <PinCard key={pin.id} pin={pin} />
      ))}
      {isSpotHere && <SpotCard />}
      {questionKeys.map((key) => (
        <AnswerCard key={key} questionKey={key} />
      ))}
    </aside>
  );
};
