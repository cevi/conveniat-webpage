'use client';

import { pictureElementId } from '@/features/concepts/components/comment-picture';
import type {
  ConceptContextValue,
  ConceptPageData,
} from '@/features/concepts/components/concept-context';
import { ConceptProvider } from '@/features/concepts/components/concept-context';
import { FormerPictures, UnsentTexts } from '@/features/concepts/components/leftovers';
import { PageNotices } from '@/features/concepts/components/page-notices';
import { PdfButton, PdfPanel } from '@/features/concepts/components/pdf-export';
import { QuestionLinks } from '@/features/concepts/components/question-links';
import { TaskList } from '@/features/concepts/components/task-list';
import { TopicSection } from '@/features/concepts/components/topic-section';
import { useConceptFeedback } from '@/features/concepts/hooks/use-concept-feedback';
import { useDrafts } from '@/features/concepts/hooks/use-drafts';
import { conceptText, formatConceptDate } from '@/features/concepts/texts';
import type React from 'react';
import { useState } from 'react';
import { flushSync } from 'react-dom';

/** Which picture of a topic is large, and which comment somebody asked to see in its picture. */
const usePictures = (
  page: ConceptPageData,
): Pick<ConceptContextValue, 'shownPictures' | 'showPicture' | 'highlightedPin' | 'showPin'> => {
  const [shownPictures, setShownPictures] = useState<Record<string, string>>({});
  const [highlightedPin, setHighlightedPin] = useState<string>();

  const showPicture = (topicKey: string, pictureKey: string): void => {
    setHighlightedPin(undefined);
    setShownPictures((current) => ({ ...current, [topicKey]: pictureKey }));
  };
  const showPin = ({ id, picture }: { id: string; picture: string }): void => {
    const topicKey = page.pictures.find(({ key }) => key === picture)?.topicKey;
    // the picture has to be on the page before it can be scrolled to
    flushSync(() => {
      if (topicKey !== undefined) showPicture(topicKey, picture);
      setHighlightedPin(id);
    });
    document
      .querySelector(`#${CSS.escape(pictureElementId(picture))}`)
      ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };
  return { shownPictures, showPicture, highlightedPin, showPin };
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
      <header className="flex items-start justify-between gap-x-[18px] gap-y-[4px] max-sm:mb-[12px] max-sm:flex-wrap">
        <h1 className="text-heading font-body mb-[8px] text-[24px] leading-[1.18] font-bold text-balance sm:text-[28px]">
          {title}
        </h1>
        {!isPreview && (
          <PdfButton isOpen={isExporting} onToggle={() => setIsExporting((isOpen) => !isOpen)} />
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

/** A concept page with everything people wrote on it, which is asked for again as it is read. */
export const ConceptPageView: React.FC<{ page: ConceptPageData }> = ({ page }) => {
  const { feedback, hasLostAccess } = useConceptFeedback(page.slug, page.feedback, page.isPreview);
  const drafts = useDrafts(page.slug);
  const pictures = usePictures(page);

  return (
    <ConceptProvider value={{ page, feedback, drafts, ...pictures }}>
      <main className="mx-auto max-w-[1240px] px-[16px] pt-[22px] pb-[44px] text-[15px] leading-[1.55] text-[#22322a] sm:px-[38px] sm:pt-[34px] sm:text-[15.5px]">
        <PageNotices hasLostAccess={hasLostAccess} />
        <PageHead page={page} />
        <TaskList />
        <QuestionLinks />
        {page.topics.map((topic) => (
          <TopicSection key={topic.key} topic={topic} />
        ))}
        <FormerPictures />
        <UnsentTexts />
      </main>
    </ConceptProvider>
  );
};
