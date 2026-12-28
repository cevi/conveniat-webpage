'use client';

import type { ConceptContextValue } from '@/features/concepts/components/concept-context';
import { questionFeedback, useConcept } from '@/features/concepts/components/concept-context';
import {
  labelClassNames,
  pinClassName,
  pinColorClassNames,
  textButtonClassName,
} from '@/features/concepts/components/concept-styles';
import {
  AnswersNote,
  answersNote,
  countText,
  NewPassageNote,
  NOTE_LINE_HEIGHT,
  NoteCard,
  PassageNote,
  PinNote,
} from '@/features/concepts/components/note';
import type { PlacedNote } from '@/features/concepts/hooks/use-fitting-notes';
import { useFittingNotes } from '@/features/concepts/hooks/use-fitting-notes';
import { questionAnchor } from '@/features/concepts/markdown/visible-topics';
import { conceptText } from '@/features/concepts/texts';
import { PASSAGE_DRAFT, questionDraft, SPOT_DRAFT } from '@/features/concepts/utils/draft-store';
import { lineOfPassage } from '@/features/concepts/utils/page-text';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';
import { useState } from 'react';

const hasAnswers = (context: ConceptContextValue, questionKey: string): boolean =>
  questionFeedback(context, questionKey).entries.length > 0 ||
  (context.drafts.texts[questionDraft(questionKey)] !== undefined && !context.page.isReadOnly);

const boxOf = (sheet: Element, selector: string): DOMRect | undefined =>
  sheet.querySelector(selector)?.getBoundingClientRect();

/** A comment that was begun in a picture that is closed again, and leads back to it. */
const BegunNote: React.FC<{ picture: string }> = ({ picture }) => {
  const { page, openPicture } = useConcept();
  return (
    <NoteCard>
      <button
        type="button"
        className="flex min-h-[44px] w-full items-center gap-[8px] px-[9px] py-[5px] text-left text-[13.5px] sm:min-h-[38px]"
        onClick={() => openPicture(picture)}
      >
        <span className={cn(pinClassName, pinColorClassNames.open)} aria-hidden="true">
          +
        </span>
        <span className="flex-1">{conceptText('newPin', page.locale)}</span>
        <span className="text-[12px] text-[#7d5068]">{conceptText('draft', page.locale)}</span>
      </button>
    </NoteCard>
  );
};

/**
 * What readers wrote about a topic, a line each: the comments on its text and pictures and the
 * answers to its questions. Beside the sheet each stands next to what it is about, and together
 * they never make the topic higher, so the text of the concept stays together; the rest is behind a
 * button. On a phone they follow the topic, the comments by their number.
 */
export const TopicNotes: React.FC<{
  /** the key of the topic, or `TASKS_PLACE` */
  place: string;
  pictureKeys?: string[];
  questionKeys?: string[];
}> = ({ place, pictureKeys = [], questionKeys = [] }) => {
  const context = useConcept();
  const { page, feedback, drafts, openNote, shownPicture } = context;
  const { locale } = page;
  const [isExpanded, setIsExpanded] = useState(false);
  const { spot, passage } = drafts;
  const begunIn =
    !page.isReadOnly &&
    spot !== undefined &&
    (drafts.texts[SPOT_DRAFT] ?? '') !== '' &&
    pictureKeys.includes(spot.picture)
      ? spot.picture
      : undefined;
  const newPassage =
    !page.isReadOnly && passage?.place === place && drafts.texts[PASSAGE_DRAFT] !== undefined
      ? passage
      : undefined;
  const comments = [
    ...feedback.pins
      .filter(({ picture }) => pictureKeys.includes(picture))
      .map((pin) => ({
        ...pin,
        content: <PinNote pin={pin} />,
        findLine: (sheet: Element): DOMRect | undefined =>
          boxOf(sheet, `[data-pin="${CSS.escape(pin.id)}"]`),
      })),
    ...feedback.passages
      .filter((comment) => comment.place === place)
      .map((comment) => ({
        ...comment,
        content: <PassageNote passage={comment} />,
        findLine: (): DOMRect | undefined => lineOfPassage(place, comment),
      })),
  ].toSorted((one, other) => one.number - other.number);
  const notes: (PlacedNote & { content: React.ReactNode })[] = [
    ...(newPassage === undefined
      ? []
      : [
          {
            name: PASSAGE_DRAFT,
            content: <NewPassageNote passage={newPassage} />,
            findLine: () => lineOfPassage(place, newPassage),
          },
        ]),
    ...(begunIn === undefined
      ? []
      : [
          {
            name: SPOT_DRAFT,
            content: <BegunNote picture={begunIn} />,
            findLine: (sheet: Element) => boxOf(sheet, `[data-picture="${CSS.escape(begunIn)}"]`),
          },
        ]),
    ...comments.map(({ id, content, findLine }) => ({ name: id, content, findLine })),
    ...questionKeys
      .filter((key) => hasAnswers(context, key))
      .map((key) => ({
        name: answersNote(key),
        content: <AnswersNote questionKey={key} />,
        findLine: (sheet: Element) =>
          boxOf(sheet, `#${CSS.escape(questionAnchor(key))} [data-label]`),
      })),
  ];
  const { column, list, fitting, places } = useFittingNotes(
    notes,
    NOTE_LINE_HEIGHT,
    newPassage === undefined ? openNote : PASSAGE_DRAFT,
  );
  // the label goes with the first note
  const first = Object.values(places).find(({ order }) => order === 0)?.space ?? 0;

  // the open note always stays, so it takes the place of the last one that fits
  const shown = new Set(notes.slice(0, fitting).map(({ name }) => name));
  if (
    openNote !== undefined &&
    !shown.has(openNote) &&
    notes.some(({ name }) => name === openNote)
  ) {
    shown.delete([...shown].at(-1) ?? '');
    shown.add(openNote);
  }
  const hidden = notes.length - shown.size;
  // a single long comment may make the topic higher, there is no other place for it
  const isFree = isExpanded || fitting === undefined;
  return (
    <div
      ref={column}
      data-notes
      className={cn(
        // the notes of the topic above may reach into the free space, and stay within reach there
        'pointer-events-none py-[18px] sm:pt-(--space) sm:pb-[10px]',
        !isFree && 'sm:absolute sm:inset-x-0 sm:top-0 sm:z-1',
      )}
      style={{ '--space': `${first}px` } as React.CSSProperties}
      hidden={notes.length === 0}
    >
      <aside aria-label={conceptText('fromReaders', locale)} className="pointer-events-auto">
        <p
          className={cn(labelClassNames.reader, 'mb-[6px] text-[12.5px] leading-[22px] font-bold')}
        >
          {conceptText('fromReaders', locale)}
        </p>
        <div ref={list} className="grid grid-cols-[minmax(0,1fr)] gap-[6px]">
          {notes.map(({ name, content }) => (
            <div
              key={name}
              data-name={name}
              style={
                {
                  '--order': places[name]?.order ?? 0,
                  '--space': `${places[name]?.order === 0 ? 0 : (places[name]?.space ?? 0)}px`,
                } as React.CSSProperties
              }
              className={cn(
                'sm:order-(--order) sm:mt-(--space)',
                !isFree && !shown.has(name) && 'sm:hidden',
              )}
            >
              {/* the open picture shows its comments itself, and a field exists only once */}
              {shownPicture === undefined && content}
            </div>
          ))}
        </div>
        {(hidden > 0 || isExpanded) && (
          <button
            type="button"
            aria-expanded={isExpanded}
            className={cn(textButtonClassName, labelClassNames.reader, 'max-sm:hidden')}
            onClick={() => setIsExpanded((current) => !current)}
          >
            {isExpanded
              ? conceptText('lessNotes', locale)
              : countText(['oneMoreNote', 'manyMoreNotes'], hidden, locale)}
          </button>
        )}
      </aside>
    </div>
  );
};
