'use client';

import type {
  ConceptContextValue,
  ConceptPageData,
} from '@/features/concepts/components/concept-context';
import { ConceptProvider, useConcept } from '@/features/concepts/components/concept-context';
import { readerChipClassName } from '@/features/concepts/components/concept-styles';
import { EditButton } from '@/features/concepts/components/edit-bar';
import { Intro } from '@/features/concepts/components/intro';
import { Leftovers } from '@/features/concepts/components/leftovers';
import { PageNotices } from '@/features/concepts/components/page-notices';
import { PdfButton, PdfPanel } from '@/features/concepts/components/pdf-export';
import { QuestionLinks } from '@/features/concepts/components/question-links';
import { SheetRow } from '@/features/concepts/components/sheet-row';
import { TaskList } from '@/features/concepts/components/task-list';
import { TopicSection } from '@/features/concepts/components/topic-section';
import { useConceptFeedback, useConceptText } from '@/features/concepts/hooks/use-concept-feedback';
import { useDrafts } from '@/features/concepts/hooks/use-drafts';
import { useTextEditor } from '@/features/concepts/hooks/use-text-editor';
import { conceptText, formatConceptDate } from '@/features/concepts/texts';
import { cn } from '@/utils/tailwindcss-override';
import { MessageSquare } from 'lucide-react';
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
      note?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      note?.focus({ preventScroll: true });
    },
    shownPicture,
    openPicture: setShownPicture,
    closePicture: () => setShownPicture(undefined),
  };
};

const PageHead: React.FC<{ page: ConceptPageData }> = ({ page }) => {
  const [isExporting, setIsExporting] = useState(false);
  const { title, locale, publishedAt, viewer, isPreview } = page;
  const seesOthers = viewer.kind === 'user' || viewer.seesOthers;
  return (
    <>
      {isPreview && (
        <p role="status" className="bg-quiet mb-[16px] rounded-[12px] px-[14px] py-[10px]">
          {conceptText('preview', locale)}
        </p>
      )}
      <header className="flex items-start justify-between gap-x-[18px] gap-y-[4px] max-lg:mb-[12px] max-lg:flex-wrap">
        <h1 className="text-heading font-body mb-[8px] text-[24px] leading-[1.18] font-bold text-balance sm:text-[28px]">
          {title}
        </h1>
        {!isPreview && (
          <div className="flex shrink-0 flex-wrap gap-[8px]">
            <Intro />
            <EditButton />
            <PdfButton isOpen={isExporting} onToggle={() => setIsExporting((isOpen) => !isOpen)} />
          </div>
        )}
      </header>
      {isExporting && <PdfPanel />}
      <p className="text-heading mb-[14px] inline-block rounded-full border border-[#cfd9d3] px-[11px] py-[4px] text-[14px] font-semibold">
        {publishedAt === undefined
          ? conceptText('notPublished', locale)
          : conceptText('version', locale, { date: formatConceptDate(publishedAt, locale) })}
      </p>
      {!isPreview && (
        <p>
          {conceptText(seesOthers ? 'introShared' : 'introOwn', locale)}{' '}
          {conceptText('processing', locale)}
        </p>
      )}
    </>
  );
};

/** Says which part of the page is the concept and which is not. */
const Legend: React.FC = () => {
  const { locale, isPreview } = useConcept().page;
  if (isPreview) return;
  return (
    <p className={cn(readerChipClassName, 'items-start rounded-[9px] py-[8px] max-sm:my-[14px]')}>
      <MessageSquare aria-hidden="true" className="mt-[2px] h-[15px] w-[15px] shrink-0" />
      {conceptText('legend', locale)}
    </p>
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
  // while a piece is open the page is shown as its field knows it, so the two never disagree
  const page = { ...initial, ...text, ...editor.field?.page };

  return (
    <ConceptProvider value={{ page, feedback, drafts, editor, ...opened }}>
      <div className="min-h-svh bg-[#e4eae6] sm:py-[24px]">
        <main className="mx-auto max-w-[1240px] text-[15px] leading-[1.55] text-[#22322a] sm:px-[20px] sm:text-[15.5px]">
          <PageNotices hasLostAccess={hasLostAccess} />
          <SheetRow edge="top" notes={<Legend />}>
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
        </main>
      </div>
    </ConceptProvider>
  );
};
