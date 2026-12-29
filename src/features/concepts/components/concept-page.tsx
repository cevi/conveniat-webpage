'use client';

import { Button } from '@/components/ui/buttons/button';
import type {
  ConceptContextValue,
  ConceptPageData,
  HistoryAction,
} from '@/features/concepts/components/concept-context';
import { ConceptProvider, useConcept } from '@/features/concepts/components/concept-context';
import { WithContents } from '@/features/concepts/components/contents';
import { EditButton } from '@/features/concepts/components/edit-bar';
import { HistoryDock } from '@/features/concepts/components/history-dock';
import { Intro } from '@/features/concepts/components/intro';
import { Leftovers } from '@/features/concepts/components/leftovers';
import { answersNote } from '@/features/concepts/components/note';
import { PageNotices } from '@/features/concepts/components/page-notices';
import { Passages } from '@/features/concepts/components/passages';
import { PdfExport } from '@/features/concepts/components/pdf-export';
import { QuestionLinks } from '@/features/concepts/components/question-links';
import { RestoreDialog } from '@/features/concepts/components/restore-dialog';
import { SheetRow } from '@/features/concepts/components/sheet-row';
import { TaskList } from '@/features/concepts/components/task-list';
import { TopicNotes } from '@/features/concepts/components/topic-notes';
import { TopicSection } from '@/features/concepts/components/topic-section';
import { useConceptFeedback, useConceptText } from '@/features/concepts/hooks/use-concept-feedback';
import { useHistory, usePastPage } from '@/features/concepts/hooks/use-concept-history';
import { useDrafts } from '@/features/concepts/hooks/use-drafts';
import { useRenamedSections } from '@/features/concepts/hooks/use-section-link';
import { useTextEditor } from '@/features/concepts/hooks/use-text-editor';
import { questionAnchor, topicAnchor } from '@/features/concepts/markdown/anchors';
import { TASKS_PLACE } from '@/features/concepts/markdown/place-text';
import { conceptText, formatConceptDate, formatConceptDateTime } from '@/features/concepts/texts';
import type { ConceptHistoryStop } from '@/features/concepts/types';
import { NO_DRAFTS } from '@/features/concepts/utils/draft-store';
import { cn } from '@/utils/tailwindcss-override';
import { History } from 'lucide-react';
import type React from 'react';
import { useEffect, useEffectEvent, useState } from 'react';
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

const HISTORY_BUTTON_ID = 'verlauf-oeffnen';

/** Opens the history of the page. It is not there while somebody changes the text. */
const HistoryButton: React.FC = () => {
  const { page, editor, openHistory } = useConcept();
  if (editor.isOn) return;
  return (
    <Button
      id={HISTORY_BUTTON_ID}
      variant="outlined"
      size="touch"
      className="h-[44px] max-sm:w-[44px] max-sm:px-0"
      aria-label={conceptText('history', page.locale)}
      onClick={() => openHistory()}
    >
      <History aria-hidden="true" className="h-[17px] w-[17px]" />
      <span className="max-sm:hidden">{conceptText('history', page.locale)}</span>
    </Button>
  );
};

/** Which version of the page this is. */
const VersionChip: React.FC = () => {
  const { page, past } = useConcept();
  const { locale, publishedAt } = page;
  let text =
    publishedAt === undefined
      ? conceptText('notPublished', locale)
      : conceptText('version', locale, { date: formatConceptDate(publishedAt, locale) });
  if (past !== undefined) {
    text = conceptText(past.isLatest ? 'latestVersion' : 'pastVersion', locale, {
      date: formatConceptDateTime(past.stop.at, locale),
    });
  }
  return (
    <p
      {...(past === undefined ? {} : { role: 'status' })}
      className={cn(
        'text-heading mb-[14px] inline-block rounded-full border border-[#cfd9d3] px-[11px] py-[4px] text-[14px] font-semibold',
        past !== undefined && 'border-[#b9b39f] bg-[#ebe8e0]',
      )}
    >
      {text}
    </p>
  );
};

const PageHead: React.FC<{ isPreview: boolean }> = ({ isPreview }) => {
  const { title, locale, viewer, isReadOnly } = useConcept().page;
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
        {!isReadOnly && (
          <div className="flex shrink-0 flex-wrap gap-[8px]">
            <Intro />
            <HistoryButton />
            <EditButton />
            <PdfExport />
          </div>
        )}
      </header>
      <VersionChip />
      {!isPreview && !seesOthers && <p>{conceptText('ownAnswersOnly', locale)}</p>}
    </>
  );
};

/** The sheet with what people wrote beside it, of today or of a point in the history. */
const Sheet: React.FC<{ isPreview: boolean }> = ({ isPreview }) => (
  <>
    <SheetRow edge="top" notes={<TopicNotes place={TASKS_PLACE} />}>
      <div className="pt-[14px] sm:pt-[26px]">
        <PageHead isPreview={isPreview} />
        <TaskList />
        <QuestionLinks />
      </div>
    </SheetRow>
    {useConcept().page.topics.map((topic) => (
      <TopicSection key={topic.key} topic={topic} />
    ))}
    <SheetRow edge="bottom" />
    <Leftovers />
    <Passages />
  </>
);

const mainClassName =
  'min-w-0 text-[15px] leading-[1.55] text-[#22322a] sm:px-[20px] sm:text-[15.5px]';

/** Goes to what happened at a point of the history, once the page of then is there. */
const useGoToStop = (
  stop: ConceptHistoryStop | undefined,
  setOpenNote: ConceptContextValue['setOpenNote'],
): void => {
  const goTo = useEffectEvent((): void => {
    if (stop === undefined) return;
    const note = stop.item?.kind === 'question' ? answersNote(stop.item.key) : stop.item?.id;
    flushSync(() => setOpenNote(note));
    const [topic] = stop.topics;
    const section = topic === undefined ? undefined : `#${CSS.escape(topicAnchor(topic.key))}`;
    const target = [
      ...(note === undefined ? [] : [`[data-note="${CSS.escape(note)}"]`]),
      ...(stop.item?.kind === 'question' ? [`#${CSS.escape(questionAnchor(stop.item.key))}`] : []),
      ...(section === undefined ? [] : [`${section} [data-change]`, section]),
      ...(stop.event === 'taskDone' || stop.event === 'taskReopened'
        ? [`[data-place="${CSS.escape(TASKS_PLACE)}"]`]
        : []),
    ]
      .map((selector) => document.querySelector(selector))
      .find((element) => element !== null);
    // a whole topic is read from its title, anything smaller stands free of the bar at the foot
    target?.scrollIntoView({
      block: target.matches('section') ? 'start' : 'center',
      behavior: 'smooth',
    });
  });
  const id = stop?.id;
  useEffect(() => {
    // the browser says it cannot flush from inside of an effect
    const frame = requestAnimationFrame(() => goTo());
    return (): void => cancelAnimationFrame(frame);
  }, [id]);
};

/** The page at a point of its history, which nobody can change, with the way through all of them. */
const PastPage: React.FC<{
  /** the page of today */
  today: Omit<ConceptContextValue, 'past' | keyof Opened>;
  /** the topic whose last change is shown first */
  topicKey: string | undefined;
  onClose: (topicKey?: string) => void;
}> = ({ today, topicKey, onClose }) => {
  const { slug } = today.page;
  const opened = useOpened();
  const [selected, setSelected] = useState<string>();
  const [action, setAction] = useState<HistoryAction>();
  const { data: history, isError } = useHistory(slug);
  const stops = history?.stops ?? [];

  const last = stops.length - 1;
  const ofTopic = stops.findLastIndex(({ topics }) => topics.some(({ key }) => key === topicKey));
  const found = stops.findIndex(({ id }) => id === selected);
  const first = ofTopic === -1 ? last : ofTopic;
  const index = found === -1 ? first : found;
  const { shown, isError: isPastError } = usePastPage(slug, stops[index]);
  useGoToStop(shown?.stop, opened.setOpenNote);

  const page = { ...today.page, ...shown?.past.text, isReadOnly: true };
  const actionTopic = action === undefined || action.kind === 'page' ? undefined : action.topic;
  return (
    <ConceptProvider
      value={{
        ...today,
        ...opened,
        page,
        feedback: shown?.past.feedback ?? today.feedback,
        // what somebody is writing belongs to the page of today
        drafts: { ...today.drafts, ...NO_DRAFTS },
        past: shown && {
          stop: shown.stop,
          isLatest: shown.stop.id === stops[last]?.id,
          restorable: shown.past.restorable,
          undoable: shown.past.undoable,
          ask: setAction,
        },
      }}
    >
      <div className="min-h-svh bg-[#ebe8e0]">
        <WithContents>
          <main className={cn(mainClassName, 'pb-[230px] sm:pb-[170px]')}>
            <Sheet isPreview={false} />
          </main>
        </WithContents>
        <HistoryDock
          history={history}
          index={index}
          hasFailed={isError || isPastError}
          onSelect={(next) => setSelected(stops[next]?.id)}
          onClose={() => onClose()}
        />
        {action !== undefined && shown !== undefined && (
          <RestoreDialog
            action={action}
            at={shown.stop.at}
            topicTitle={page.topics.find(({ key }) => key === actionTopic)?.title ?? ''}
            onDone={() => onClose(actionTopic)}
            onClose={() => setAction(undefined)}
          />
        )}
      </div>
    </ConceptProvider>
  );
};

/** A concept page with everything people wrote on it, which is asked for again as it is read. */
export const ConceptPageView: React.FC<{ page: ConceptPageData }> = ({ page: initial }) => {
  const { slug, isReadOnly: isPreview } = initial;
  const [isEditing, setIsEditing] = useState(false);
  const [history, setHistory] = useState<{ topicKey: string | undefined }>();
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
  const value = {
    page,
    feedback,
    drafts,
    editor,
    openHistory: (topicKey?: string): void => setHistory({ topicKey }),
  };

  if (history !== undefined) {
    return (
      <PastPage
        today={value}
        topicKey={history.topicKey}
        onClose={(topicKey) => {
          flushSync(() => setHistory(undefined));
          if (topicKey === undefined) {
            document
              .querySelector<HTMLElement>(`#${HISTORY_BUTTON_ID}`)
              ?.focus({ preventScroll: true });
          } else {
            document.querySelector(`#${CSS.escape(topicAnchor(topicKey))}`)?.scrollIntoView();
          }
        }}
      />
    );
  }
  return (
    <ConceptProvider value={{ ...value, ...opened }}>
      <div className="min-h-svh bg-[#e4eae6]">
        <WithContents>
          <main className={mainClassName}>
            <PageNotices hasLostAccess={hasLostAccess} />
            <Sheet isPreview={isPreview} />
          </main>
        </WithContents>
      </div>
    </ConceptProvider>
  );
};
