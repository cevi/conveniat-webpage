'use client';

import { EntryComposer } from '@/features/concepts/components/composer';
import { questionFeedback, useConcept } from '@/features/concepts/components/concept-context';
import {
  labelClassNames,
  pinClassName,
  pinColorClassNames,
  readerCardClassNames,
  textButtonClassName,
} from '@/features/concepts/components/concept-styles';
import { EntryThread } from '@/features/concepts/components/entry-thread';
import { SettleButton } from '@/features/concepts/components/settle-button';
import type { ConceptTextKey } from '@/features/concepts/texts';
import { conceptText } from '@/features/concepts/texts';
import type { ConceptEntry, ConceptPin } from '@/features/concepts/types';
import { pinDraft, questionDraft, SPOT_DRAFT } from '@/features/concepts/utils/draft-store';
import type { RouterInputs } from '@/trpc/client';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

/** The names of the notes, by which one of them is open: a comment by its id, answers by their key. */
export const answersNote = (questionKey: string): string => `frage:${questionKey}`;

/** How high a closed note is with the space below it, see `use-fitting-notes.ts`. */
export const NOTE_LINE_HEIGHT = 46;

/** "1 Antwort" or "3 Antworten" */
export const countText = (
  [one, many]: [ConceptTextKey, ConceptTextKey],
  n: number,
  locale: Locale,
): string => conceptText(n === 1 ? one : many, locale, { n });

/** What readers wrote. Its pink sets it apart from the text of the concept. */
export const NoteCard: React.FC<{ isClosed?: boolean; children: React.ReactNode }> = ({
  isClosed = false,
  children,
}) => (
  <div
    className={cn(
      'rounded-[9px] border text-[14px] leading-[1.45]',
      readerCardClassNames[isClosed ? 'closed' : 'open'],
    )}
  >
    {children}
  </div>
);

/** One line with the start of what somebody wrote, which opens to the whole of it. */
const Note: React.FC<{
  name: string;
  sign: React.ReactNode;
  /** what the line is about, for a screen reader, whom the number alone tells nothing */
  title: string;
  entries: ConceptEntry[];
  isClosed: boolean;
  hasDraft: boolean;
  children: React.ReactNode;
}> = ({ name, sign, title, entries, isClosed, hasDraft, children }) => {
  const { page, openNote, setOpenNote } = useConcept();
  const { locale } = page;
  const isOpen = openNote === name;
  const replies = entries.length - 1;
  let state = replies > 0 ? countText(['oneAnswer', 'manyAnswers'], replies, locale) : '';
  if (isClosed) state = conceptText('closed', locale);
  if (hasDraft) state = conceptText('draft', locale);
  return (
    <NoteCard isClosed={isClosed}>
      <button
        type="button"
        data-note={name}
        aria-expanded={isOpen}
        onClick={() => setOpenNote(isOpen ? undefined : name)}
        className="flex min-h-[44px] w-full scroll-mt-[90px] items-center gap-[8px] rounded-[9px] px-[9px] py-[5px] text-left text-[13.5px] sm:min-h-[38px]"
      >
        {sign}
        {!isOpen && <span className="sr-only">{title}</span>}
        <span className={cn('min-w-0 flex-1 truncate', isOpen && 'font-bold')}>
          {/* the open note says the text below */}
          {isOpen ? title : (entries[0]?.text ?? title)}
        </span>
        {state !== '' && (
          <span className="shrink-0 text-[12px] text-[#7d5068] sm:max-lg:hidden">{state}</span>
        )}
      </button>
      {isOpen && <div className="px-[10px] pb-[8px]">{children}</div>}
    </NoteCard>
  );
};

/** The answers to a question. */
export const AnswersNote: React.FC<{ questionKey: string }> = ({ questionKey }) => {
  const context = useConcept();
  const { page, drafts, openNote } = context;
  const { locale } = page;
  const name = answersNote(questionKey);
  const { number, state, entries } = questionFeedback(context, questionKey);
  const draftKey = questionDraft(questionKey);
  const isWriting = drafts.texts[draftKey] !== undefined && !page.isPreview;
  const isClosed = state === 'closed';
  const target = { kind: 'question', key: questionKey } as const;
  return (
    <Note
      name={name}
      sign={
        openNote !== name && (
          <b aria-hidden="true" className={cn(labelClassNames.reader, 'shrink-0 font-bold')}>
            {conceptText('question', locale, { n: number })}
          </b>
        )
      }
      title={conceptText('aboutQuestion', locale, { n: number })}
      entries={entries}
      isClosed={isClosed}
      hasDraft={(drafts.texts[draftKey] ?? '') !== ''}
    >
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
            className={cn(textButtonClassName, labelClassNames.reader)}
            onClick={() => drafts.open(draftKey)}
          >
            {conceptText('answerMore', locale)}
          </button>
        )}
        {!isClosed && entries.length > 0 && <SettleButton target={target} isClosed={false} />}
      </div>
    </Note>
  );
};

/** A comment on a spot of a picture, with everything that was replied to it. */
export const PinNote: React.FC<{
  pin: ConceptPin;
  /** whether the picture is open next to the note already */
  isAtPicture?: boolean;
}> = ({ pin, isAtPicture = false }) => {
  const { page, drafts, openPicture } = useConcept();
  const { locale } = page;
  const draftKey = pinDraft(pin.id);
  const isWriting = drafts.texts[draftKey] !== undefined && !page.isPreview;
  const isClosed = pin.closed !== undefined;
  const target = { kind: 'pin', id: pin.id } as const;
  return (
    <Note
      name={pin.id}
      sign={
        <span
          aria-hidden="true"
          className={cn(pinClassName, pinColorClassNames[isClosed ? 'closed' : 'open'])}
        >
          {pin.number}
        </span>
      }
      title={conceptText('pin', locale, { n: pin.number })}
      entries={pin.entries}
      isClosed={isClosed}
      hasDraft={(drafts.texts[draftKey] ?? '') !== ''}
    >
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
            className={cn(textButtonClassName, labelClassNames.reader)}
            onClick={() => drafts.open(draftKey)}
          >
            {conceptText('answer', locale)}
          </button>
        )}
        {!isAtPicture && (
          <button
            type="button"
            className={cn(textButtonClassName, labelClassNames.reader)}
            onClick={() => openPicture(pin.picture)}
          >
            {conceptText('toPicture', locale)}
          </button>
        )}
        <SettleButton target={target} isClosed={isClosed} />
      </div>
    </Note>
  );
};

/** The comment somebody is writing on a new spot, in the open picture. */
export const SpotNote: React.FC = () => {
  const { page, drafts } = useConcept();
  const { locale } = page;
  if (drafts.spot === undefined || drafts.texts[SPOT_DRAFT] === undefined) return;
  const target: RouterInputs['concept']['createEntry']['target'] = {
    kind: 'spot',
    ...drafts.spot,
  };
  return (
    <NoteCard>
      <div className="px-[10px] py-[8px]">
        <p className="text-heading flex items-center gap-[8px] font-bold">
          <span className={cn(pinClassName, pinColorClassNames.open)} aria-hidden="true">
            +
          </span>
          {conceptText('newPin', locale)}
        </p>
        <EntryComposer
          draftKey={SPOT_DRAFT}
          target={target}
          label={conceptText('writeComment', locale)}
        />
      </div>
    </NoteCard>
  );
};
