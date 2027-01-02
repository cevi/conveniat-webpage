'use client';

import { CommentPicture } from '@/features/concepts/components/comment-picture';
import type { ConceptPageData } from '@/features/concepts/components/concept-context';
import { useConcept } from '@/features/concepts/components/concept-context';
import {
  mutedClassName,
  textButtonClassName,
  topicTitleClassName,
} from '@/features/concepts/components/concept-styles';
import { NoteCard, PassageNote, PinNote } from '@/features/concepts/components/note';
import { TASKS_PLACE } from '@/features/concepts/markdown/place-text';
import { conceptText } from '@/features/concepts/texts';
import {
  entryDraft,
  PASSAGE_DRAFT,
  pinDraft,
  questionDraft,
  SPOT_DRAFT,
} from '@/features/concepts/utils/draft-store';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

const sectionClassName = 'px-[12px] pt-[26px] sm:px-[44px]';

/** The comments on pictures the page no longer shows, each picture with its own. */
const FormerPictures: React.FC = () => {
  const { page, feedback, shownPicture } = useConcept();
  const shown = new Set(page.pictures.map(({ key }) => key));
  const former = [...new Set(feedback.pins.map(({ picture }) => picture))].filter(
    (key) => !shown.has(key),
  );
  if (former.length === 0) return;
  return (
    <section className={sectionClassName}>
      <h2 className={topicTitleClassName}>{conceptText('formerPictures', page.locale)}</h2>
      {former.map((key) => (
        <div
          key={key}
          className="mb-[26px] grid items-start gap-[14px] sm:grid-cols-[220px_minmax(0,1fr)] sm:gap-[20px]"
        >
          <CommentPicture picture={{ key, caption: '' }} isFormer />
          <div className="grid grid-cols-[minmax(0,1fr)] gap-[6px]">
            {(shownPicture === undefined ? feedback.pins : [])
              .filter(({ picture }) => picture === key)
              .map((pin) => (
                <PinNote key={pin.id} pin={pin} />
              ))}
          </div>
        </div>
      ))}
    </section>
  );
};

/** The places in the text somebody can comment on. */
const placesOf = ({ topics, tasks }: ConceptPageData): Set<string> =>
  new Set([...topics.map(({ key }) => key), ...(tasks.length > 0 ? [TASKS_PLACE] : [])]);

/** The comments on topics the page no longer shows. */
const FormerPassages: React.FC = () => {
  const { page, feedback } = useConcept();
  const places = placesOf(page);
  const former = feedback.passages.filter(({ place }) => !places.has(place));
  if (former.length === 0) return;
  return (
    <section className={sectionClassName}>
      <h2 className={topicTitleClassName}>{conceptText('formerPassages', page.locale)}</h2>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-[6px]">
        {former.map((passage) => (
          <PassageNote key={passage.id} passage={passage} />
        ))}
      </div>
    </section>
  );
};

/** Texts whose question, comment or picture is gone since somebody began to type them. */
const UnsentTexts: React.FC = () => {
  const { page, feedback, drafts } = useConcept();
  if (page.isReadOnly) return;
  const { locale } = page;
  const questions = page.topics.flatMap(({ blocks }) =>
    blocks.flatMap((block) => (block.type === 'question' ? [block.key] : [])),
  );
  const entries = [...feedback.questions, ...feedback.pins, ...feedback.passages].flatMap(
    (item) => item.entries,
  );
  const places = new Set([
    ...questions.map((key) => questionDraft(key)),
    ...[...feedback.pins, ...feedback.passages].map(({ id }) => pinDraft(id)),
    ...entries.map(({ id }) => entryDraft(id)),
    ...(page.pictures.some(({ key }) => key === drafts.spot?.picture) ? [SPOT_DRAFT] : []),
    ...(placesOf(page).has(drafts.passage?.place ?? '') ? [PASSAGE_DRAFT] : []),
  ]);
  const lost = Object.entries(drafts.texts).filter(
    ([key, text]) => text.trim() !== '' && !places.has(key),
  );
  if (lost.length === 0) return;
  return (
    <section className={sectionClassName}>
      <h2 className={topicTitleClassName}>{conceptText('unsentTitle', locale)}</h2>
      <p className={cn(mutedClassName, 'mb-[10px]')}>{conceptText('unsentHint', locale)}</p>
      <div className="grid gap-[10px]">
        {lost.map(([key, text]) => (
          <NoteCard key={key}>
            <div className="px-[12px] py-[8px]">
              <p className="[overflow-wrap:anywhere] whitespace-pre-wrap">{text}</p>
              <button
                type="button"
                className={cn(textButtonClassName, 'text-[#53655b]')}
                onClick={() => drafts.close(key)}
              >
                {conceptText('discard', locale)}
              </button>
            </div>
          </NoteCard>
        ))}
      </div>
    </section>
  );
};

/** What is left of what readers wrote, below the sheet, as it belongs to nothing on it any more. */
export const Leftovers: React.FC = () => (
  <>
    <FormerPictures />
    <FormerPassages />
    <UnsentTexts />
  </>
);
