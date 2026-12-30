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
import { useSectionLink } from '@/features/concepts/hooks/use-section-link';
import { commentAnchor } from '@/features/concepts/markdown/anchors';
import type { ConceptTextKey } from '@/features/concepts/texts';
import { conceptText } from '@/features/concepts/texts';
import type { ConceptEntry, ConceptPassage, ConceptPin } from '@/features/concepts/types';
import type { DraftPassage } from '@/features/concepts/utils/draft-store';
import {
  PASSAGE_DRAFT,
  pinDraft,
  questionDraft,
  SPOT_DRAFT,
} from '@/features/concepts/utils/draft-store';
import { scrollToPassage } from '@/features/concepts/utils/page-text';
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
  const [first] = entries;
  const firstLine =
    first?.isDeleted === true ? conceptText('entryDeleted', locale) : (first?.text ?? title);
  let state = replies > 0 ? countText(['oneAnswer', 'manyAnswers'], replies, locale) : '';
  if (isClosed) state = conceptText('closed', locale);
  if (hasDraft) state = conceptText('draft', locale);
  return (
    // a settled note steps back until somebody opens it
    <NoteCard isClosed={isClosed && !isOpen}>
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
          {isOpen ? title : firstLine}
        </span>
        {state !== '' && (
          <span
            className={cn(
              'shrink-0 text-[12px] sm:max-lg:hidden',
              (!isClosed || isOpen) && 'text-[#7d5068]',
            )}
          >
            {state}
          </span>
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
  const isWriting = drafts.texts[draftKey] !== undefined && !page.isReadOnly;
  const isClosed = state === 'closed';
  const target = { kind: 'question', key: questionKey } as const;
  return (
    <Note
      name={name}
      sign={
        openNote !== name && (
          <b
            aria-hidden="true"
            className={cn('shrink-0 font-bold', !isClosed && labelClassNames.reader)}
          >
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
        {!isWriting && !isClosed && !page.isReadOnly && (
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

/** Copies the link that opens the page at a comment. */
const CopyLinkButton: React.FC<{ number: number }> = ({ number }) => {
  const { page, past } = useConcept();
  const { feedback, copy } = useSectionLink(commentAnchor(number));
  // a link leads to the page of today and never to an old state
  if (past !== undefined) return;
  const message =
    feedback === undefined
      ? undefined
      : conceptText(feedback === 'copied' ? 'linkCopied' : 'linkNotCopied', page.locale);
  return (
    <>
      <button
        type="button"
        className={cn(
          textButtonClassName,
          feedback === 'failed' ? 'text-danger-text' : labelClassNames.reader,
        )}
        onClick={() => void copy()}
      >
        {message ?? conceptText('copyLink', page.locale)}
      </button>
      <span role="status" className="sr-only">
        {message}
      </span>
    </>
  );
};

/** A comment, with what was replied to it. */
const CommentNote: React.FC<{
  comment: Omit<ConceptPin, 'picture' | 'x' | 'y' | 'topic'>;
  /** what the comment is about, above it */
  about?: React.ReactNode;
  /** the way to what it is about */
  goTo?: { label: string; onClick: () => void } | undefined;
}> = ({ comment, about, goTo }) => {
  const { page, drafts } = useConcept();
  const { locale } = page;
  const { id, number, entries, closed } = comment;
  const draftKey = pinDraft(id);
  const isWriting = drafts.texts[draftKey] !== undefined && !page.isReadOnly;
  const isClosed = closed !== undefined;
  const target = { kind: 'pin', id } as const;
  return (
    <Note
      name={id}
      sign={
        <span
          aria-hidden="true"
          className={cn(pinClassName, pinColorClassNames[isClosed ? 'closed' : 'open'])}
        >
          {number}
        </span>
      }
      title={conceptText('pin', locale, { n: number })}
      entries={entries}
      isClosed={isClosed}
      hasDraft={(drafts.texts[draftKey] ?? '') !== ''}
    >
      {about}
      <EntryThread entries={entries} />
      {isWriting && (
        <EntryComposer
          draftKey={draftKey}
          target={target}
          label={conceptText('writeComment', locale)}
        />
      )}
      <div className="flex flex-wrap items-center gap-x-[14px]">
        {!isWriting && !isClosed && !page.isReadOnly && (
          <button
            type="button"
            className={cn(textButtonClassName, labelClassNames.reader)}
            onClick={() => drafts.open(draftKey)}
          >
            {conceptText('answer', locale)}
          </button>
        )}
        {goTo !== undefined && (
          <button
            type="button"
            className={cn(textButtonClassName, labelClassNames.reader)}
            onClick={goTo.onClick}
          >
            {goTo.label}
          </button>
        )}
        <CopyLinkButton number={number} />
        <SettleButton target={target} isClosed={isClosed} />
      </div>
    </Note>
  );
};

/** A comment on a spot of a picture. */
export const PinNote: React.FC<{
  pin: ConceptPin;
  /** whether the picture is open next to the note already */
  isAtPicture?: boolean;
}> = ({ pin, isAtPicture = false }) => {
  const { page, openPicture } = useConcept();
  return (
    <CommentNote
      comment={pin}
      goTo={
        isAtPicture
          ? undefined
          : {
              label: conceptText('toPicture', page.locale),
              onClick: () => openPicture(pin.picture),
            }
      }
    />
  );
};

/** The words of the concept a comment is about, in its colours and not in those of the readers. */
const Quote: React.FC<{ children: string }> = ({ children }) => (
  <blockquote className="mb-[6px] line-clamp-3 border-l-[3px] border-[#cfd9d3] pl-[9px] text-[13.5px] [overflow-wrap:anywhere] text-[#53655b]">
    {children}
  </blockquote>
);

/** A comment on a passage of the text. It keeps the words it is about when they are changed. */
export const PassageNote: React.FC<{ passage: ConceptPassage }> = ({ passage }) => {
  const { locale } = useConcept().page;
  const { place, quote, isChanged } = passage;
  return (
    <CommentNote
      comment={passage}
      about={
        <>
          <Quote>{quote}</Quote>
          {isChanged && (
            <p className="mb-[6px] text-[13px] text-[#7d5068]">
              {conceptText('passageChanged', locale)}
            </p>
          )}
        </>
      }
      goTo={
        isChanged
          ? undefined
          : {
              label: conceptText('toPassage', locale),
              onClick: () => scrollToPassage(place, passage),
            }
      }
    />
  );
};

/** A new comment while somebody is writing it. */
const NewCommentNote: React.FC<{
  draftKey: string;
  target: RouterInputs['concept']['createEntry']['target'];
  about?: React.ReactNode;
}> = ({ draftKey, target, about }) => {
  const { locale } = useConcept().page;
  return (
    <NoteCard>
      <div data-new-note className="px-[10px] py-[8px]">
        <p className="text-heading mb-[6px] flex items-center gap-[8px] font-bold">
          <span className={cn(pinClassName, pinColorClassNames.open)} aria-hidden="true">
            +
          </span>
          {conceptText('newPin', locale)}
        </p>
        {about}
        <EntryComposer
          draftKey={draftKey}
          target={target}
          label={conceptText('writeComment', locale)}
        />
      </div>
    </NoteCard>
  );
};

/** The comment on a new spot, in the open picture. */
export const SpotNote: React.FC = () => {
  const { spot, texts } = useConcept().drafts;
  if (spot === undefined || texts[SPOT_DRAFT] === undefined) return;
  return <NewCommentNote draftKey={SPOT_DRAFT} target={{ kind: 'spot', ...spot }} />;
};

/** The comment on a passage somebody has marked. */
export const NewPassageNote: React.FC<{ passage: DraftPassage }> = ({ passage }) => (
  <NewCommentNote
    draftKey={PASSAGE_DRAFT}
    target={{ kind: 'passage', ...passage }}
    about={<Quote>{passage.quote}</Quote>}
  />
);
