'use client';

import type {
  ConceptContextValue,
  ConceptPageData,
} from '@/features/concepts/components/concept-context';
import { ConceptProvider } from '@/features/concepts/components/concept-context';
import { WithContents } from '@/features/concepts/components/contents';
import { EditButton } from '@/features/concepts/components/edit-bar';
import { Intro } from '@/features/concepts/components/intro';
import { Leftovers } from '@/features/concepts/components/leftovers';
import { PageNotices } from '@/features/concepts/components/page-notices';
import { Passages } from '@/features/concepts/components/passages';
import { PdfExport } from '@/features/concepts/components/pdf-export';
import { QuestionLinks } from '@/features/concepts/components/question-links';
import { SheetRow } from '@/features/concepts/components/sheet-row';
import { TaskList } from '@/features/concepts/components/task-list';
import { TopicNotes } from '@/features/concepts/components/topic-notes';
import { TopicSection } from '@/features/concepts/components/topic-section';
import { useConceptFeedback, useConceptText } from '@/features/concepts/hooks/use-concept-feedback';
import { useDrafts } from '@/features/concepts/hooks/use-drafts';
import { useRenamedSections } from '@/features/concepts/hooks/use-section-link';
import { useTextEditor } from '@/features/concepts/hooks/use-text-editor';
import { TASKS_PLACE } from '@/features/concepts/markdown/place-text';
import { conceptText, formatConceptDate } from '@/features/concepts/texts';
import type React from 'react';
import { useState } from 'react';
import { flushSync } from 'react-dom';

type Opened = Pick<
  ConceptContextValue,
  'openNote' | 'setOpenNote' | 'showNote' | 'shownPicture' | 'openPicture' | 'closePicture'
>;

/** Which note and which picture are open, one of each at most. */
const useOpened = (): Opened => {
  const [openNote, setOpenNote] = useState<string>();
  const [shownPicture, setShownPicture] = useState<string>();
  return {
    openNote,
    setOpenNote,
    showNote: (name): void => {
      // it has to be on the page before it can be scrolled to
      flushSync(() => setOpenNote(name));
      const note = document.querySelector<HTMLElement>(`[data-note="${CSS.escape(name)}"]`);
      // the whole note, not only its first line
      note?.parentElement?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      note?.focus({ preventScroll: true });
    },
    shownPicture,
    openPicture: setShownPicture,
    closePicture: () => setShownPicture(undefined),
  };
};

const PageHead: React.FC<{ page: ConceptPageData }> = ({ page }) => {
  const { title, locale, publishedAt, viewer, isPreview } = page;
  const seesOthers = viewer.kind === 'user' || viewer.seesOthers;
  return (
    <>
      {isPreview && (
        <p role="status" className="bg-quiet mb-[16px] rounded-[12px] px-[14px] py-[10px]">
          {conceptText('preview', locale)}
        </p>
      )}
      {/* the buttons go below a title they would squeeze into a narrow column */}
      <header className="mb-[12px] flex flex-wrap items-start justify-between gap-x-[18px] gap-y-[4px]">
        <h1 className="text-heading font-body mb-[8px] min-w-[min(100%,340px)] flex-1 text-[24px] leading-[1.18] font-bold text-balance sm:text-[28px]">
          {title}
        </h1>
        {!isPreview && (
          <div className="flex shrink-0 flex-wrap gap-[8px]">
            <Intro />
            <EditButton />
            <PdfExport />
          </div>
        )}
      </header>
      <p className="text-heading mb-[14px] inline-block rounded-full border border-[#cfd9d3] px-[11px] py-[4px] text-[14px] font-semibold">
        {publishedAt === undefined
          ? conceptText('notPublished', locale)
          : conceptText('version', locale, { date: formatConceptDate(publishedAt, locale) })}
      </p>
      {!isPreview && !seesOthers && <p>{conceptText('ownAnswersOnly', locale)}</p>}
    </>
  );
};

/** A concept page with everything people wrote on it, which is asked for again as it is read. */
export const ConceptPageView: React.FC<{ page: ConceptPageData }> = ({ page: initial }) => {
  const { slug, isPreview } = initial;
  const [isEditing, setIsEditing] = useState(false);
  const { feedback, hasLostAccess } = useConceptFeedback(
    slug,
    initial.feedback,
    isPreview,
    isEditing,
  );
  const text = useConceptText(slug, initial, isPreview ? undefined : feedback.publishedAt);
  const editor = useTextEditor(slug, text, { isOn: isEditing, setIsOn: setIsEditing });
  const drafts = useDrafts(slug);
  const opened = useOpened();
  useRenamedSections();
  // while a piece is open the page is shown as its field knows it, so the two never disagree
  const page = { ...initial, ...text, ...editor.field?.page };

  return (
    <ConceptProvider value={{ page, feedback, drafts, editor, ...opened }}>
      <div className="min-h-svh bg-[#e4eae6]">
        <WithContents>
          <main className="min-w-0 text-[15px] leading-[1.55] text-[#22322a] sm:px-[20px] sm:text-[15.5px]">
            <PageNotices hasLostAccess={hasLostAccess} />
            <SheetRow edge="top" notes={<TopicNotes place={TASKS_PLACE} />}>
              <div className="pt-[14px] sm:pt-[26px]">
                <PageHead page={page} />
                <TaskList />
                <QuestionLinks />
              </div>
            </SheetRow>
            {page.topics.map((topic) => (
              <TopicSection key={topic.key} topic={topic} />
            ))}
            <SheetRow edge="bottom" />
            <Leftovers />
            <Passages />
          </main>
        </WithContents>
      </div>
    </ConceptProvider>
  );
};
