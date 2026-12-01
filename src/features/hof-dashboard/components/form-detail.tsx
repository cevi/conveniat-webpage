'use client';
import type {
  HofDashboardDocument,
  HofDashboardEntry,
  HofDashboardForm,
} from '@/features/hof-dashboard/api/hof-dashboard-data';
import {
  EntryStanding,
  PRIMARY_BUTTON_CLASS,
  ProgressLine,
  SECONDARY_BUTTON_CLASS,
  SectionHeading,
} from '@/features/hof-dashboard/components/dashboard-ui';
import { DocumentLinks } from '@/features/hof-dashboard/components/document-links';
import { EntryAnswers } from '@/features/hof-dashboard/components/entry-answers';
import { EntryReview } from '@/features/hof-dashboard/components/entry-review';
import { EntryTimeline } from '@/features/hof-dashboard/components/review-timeline';
import { MATERIAL_AREA, type HofDashboardArea } from '@/features/hof-dashboard/constants';
import { useWarnBeforeLeaving } from '@/features/hof-dashboard/hooks/use-warn-before-leaving';
import { useWithdrawSubmission } from '@/features/hof-dashboard/hooks/use-withdraw-submission';
import { formatDate, formatDay, translate, type TextKey } from '@/features/hof-dashboard/texts';
import { entryHeading } from '@/features/hof-dashboard/utils/entry-heading';
import type { SubmissionProgress } from '@/features/hof-dashboard/utils/submission-progress';
import { isWaiting } from '@/features/hof-dashboard/utils/waiting-entries';
import AccordionItem from '@/features/payload-cms/components/accordion/accordion-item';
import { FormBlock } from '@/features/payload-cms/components/form';
import { EarlierAnswersContext } from '@/features/payload-cms/components/form/earlier-answers';
import { useTRPC } from '@/trpc/client';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { ChevronDown, ShoppingCart, Trash2, Upload } from 'lucide-react';
import type React from 'react';
import { useCallback, useId, useMemo, useRef, useState } from 'react';

import { useQueryClient } from '@tanstack/react-query';

/** Takes a submission back after a second, inline question: no dialog over the page. */
const WithdrawAction: React.FC<{ locale: Locale; onWithdraw: () => Promise<void> }> = ({
  locale,
  onWithdraw,
}) => {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  // stable, so the focus moves once when the question appears and not on every render
  const focusOnMount = useCallback((button: HTMLButtonElement | null) => button?.focus(), []);
  if (!asking) {
    return (
      <button
        type="button"
        className="-mx-2 inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-base font-semibold text-green-700 transition hover:bg-gray-50 hover:text-green-900"
        onClick={() => setAsking(true)}
      >
        <Trash2 className="h-4 w-4" aria-hidden />
        {translate('withdraw', locale)}
      </button>
    );
  }
  return (
    <div role="group" className="flex flex-wrap items-center gap-3">
      <p className="text-base text-green-900">{translate('withdrawQuestion', locale)}</p>
      <div className="flex gap-2">
        <button
          type="button"
          aria-disabled={busy}
          className="border-danger-line text-danger-text hover:bg-danger-soft inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border bg-white px-4 text-base font-semibold transition aria-disabled:opacity-50"
          onClick={() => {
            if (busy) return;
            setBusy(true);
            void onWithdraw().finally(() => {
              setBusy(false);
              setAsking(false);
            });
          }}
        >
          <Trash2 className="h-4 w-4" aria-hidden />
          {translate('withdrawConfirm', locale)}
        </button>
        <button
          type="button"
          className={SECONDARY_BUTTON_CLASS}
          onClick={() => setAsking(false)}
          // the button that asked is gone, so the focus lands on the safe answer
          ref={focusOnMount}
        >
          {translate('cancel', locale)}
        </button>
      </div>
    </div>
  );
};

/**
 * One submission: where it stands, its history of who handed it in and every answer and
 * comment of the Ressort, and what the Hof handed in.
 */
const EntryBlock: React.FC<{
  entry: HofDashboardEntry;
  heading: string;
  /** Off for the version that counts: the card's own status already says where it stands. */
  showStatus?: boolean;
  /** Set for a reviewer, who answers the submission here instead. */
  reviewFor?: string | undefined;
  /** Whether a reviewer can mark it final: the version that counts of a form of versions. */
  canFinalize?: boolean;
  area: HofDashboardArea;
  /** Off for the only version there is. */
  showHeading?: boolean;
  quoted?: string | undefined;
  /** Off for an earlier version, which is not answered anymore. */
  counts?: boolean;
  locale: Locale;
  onWithdraw: (id: string) => Promise<void>;
}> = ({
  entry,
  heading,
  showStatus = true,
  reviewFor,
  canFinalize = false,
  area,
  counts = true,
  showHeading = true,
  quoted,
  locale,
  onWithdraw,
}) => {
  const [draft, setDraft] = useState('');
  useWarnBeforeLeaving(draft.trim() !== '');
  return (
    <div className="space-y-4">
      {showHeading && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h4 className="text-base font-semibold text-green-900">{heading}</h4>
          {showStatus && <EntryStanding status={entry.status} locale={locale} />}
        </div>
      )}
      <EntryTimeline entry={entry} quoted={quoted} locale={locale} />
      <EntryAnswers answers={entry.answers} locale={locale} />
      {reviewFor !== undefined && (
        <EntryReview
          entry={entry}
          name={heading}
          hofId={reviewFor}
          area={area}
          waits={counts && isWaiting(entry)}
          canFinalize={canFinalize}
          oneOfMany={!canFinalize}
          draft={draft}
          onDraft={setDraft}
          locale={locale}
        />
      )}
      {/* taking it back is the Hof's; a reviewer answers it above instead */}
      {entry.withdrawable && reviewFor === undefined && (
        <WithdrawAction locale={locale} onWithdraw={() => onWithdraw(entry.id)} />
      )}
    </div>
  );
};

/** One entry of a form that takes several, folded away until it is the one to look at. */
const FoldedEntry: React.FC<{
  entry: HofDashboardEntry;
  heading: string;
  startOpen: boolean;
  children: React.ReactNode;
  locale: Locale;
}> = ({ entry, heading, startOpen, children, locale }) => {
  const [open, setOpen] = useState(startOpen);
  const id = useId();
  return (
    <div>
      <h4>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          className="flex min-h-12 w-full cursor-pointer items-center gap-3 py-2 text-left focus-visible:outline-2 focus-visible:outline-green-600"
          onClick={() => setOpen(!open)}
        >
          <span className="min-w-0 flex-1 text-base font-semibold text-green-900">{heading}</span>
          <EntryStanding status={entry.status} locale={locale} />
          <ChevronDown
            aria-hidden
            className={cn('h-4 w-4 shrink-0 text-green-500 transition', open && 'rotate-180')}
          />
        </button>
      </h4>
      <div id={id} hidden={!open} className="pb-4">
        {children}
      </div>
    </div>
  );
};

/** The label of the button that opens the form, after what there is already. */
const actionLabel = (form: HofDashboardForm): TextKey => {
  const first = form.entries.length === 0;
  if (form.area === MATERIAL_AREA) return first ? 'placeOrder' : 'changeOrder';
  if (first) return 'handIn';
  return form.mode === 'versions' ? 'handInNewVersion' : 'handInAnother';
};

/** What the button's neighbour says about handing in again; nothing for a form of entries. */
const actionHint = (form: HofDashboardForm, locale: Locale): string | undefined => {
  if (form.mode === 'entries') return undefined;
  if (form.area === MATERIAL_AREA && form.deadline !== undefined) {
    return translate('orderHint', locale, { date: formatDay(form.deadline, locale, 'long') });
  }
  return translate('versionsHint', locale);
};

/** What heads what was handed in. */
const submissionsTitle = ({ entries }: HofDashboardForm, isReviewer: boolean): TextKey => {
  if (isReviewer) return 'hofSubmissions';
  return entries.length === 1 ? 'yourSubmission' : 'yourSubmissions';
};

/** What the Hof handed in so far: the newest version with the earlier ones folded away below. */
const Submissions: React.FC<{
  form: HofDashboardForm;
  hofId: string;
  isReviewer: boolean;
  onWithdrawn: () => void;
  /** The comment shown above already. */
  quoted: string | undefined;
  locale: Locale;
}> = ({ form, hofId, isReviewer, onWithdrawn, quoted, locale }) => {
  const [showEarlier, setShowEarlier] = useState(false);
  const withdrawSubmission = useWithdrawSubmission(hofId, locale);
  const withdraw = async (submissionId: string): Promise<void> => {
    await withdrawSubmission(submissionId);
    onWithdrawn();
  };
  const earlierId = useId();
  const [current, ...earlier] = form.entries;

  if (current === undefined) {
    return <p className="text-base text-green-700">{translate('nothingYet', locale)}</p>;
  }

  if (form.mode === 'entries') {
    return (
      <div className="divide-line border-line divide-y border-y">
        {form.entries.map((entry, index) => (
          <FoldedEntry
            key={entry.id}
            entry={entry}
            heading={entryHeading(form, index, locale)}
            startOpen={
              form.entries.length === 1 ||
              (isReviewer ? isWaiting(entry) : entry.status === 'revisionRequired')
            }
            locale={locale}
          >
            <EntryBlock
              entry={entry}
              heading={entryHeading(form, index, locale)}
              showHeading={false}
              locale={locale}
              reviewFor={isReviewer ? hofId : undefined}
              area={form.area}
              onWithdraw={withdraw}
            />
          </FoldedEntry>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <EntryBlock
        // a new version is a new answer, with nothing left of the one to the last
        key={current.id}
        entry={current}
        showHeading={earlier.length > 0}
        quoted={quoted}
        heading={entryHeading(form, 0, locale)}
        showStatus={false}
        reviewFor={isReviewer ? hofId : undefined}
        area={form.area}
        canFinalize
        locale={locale}
        onWithdraw={withdraw}
      />
      {earlier.length > 0 && (
        <AccordionItem
          titleElement={
            <span className="text-sm font-semibold text-gray-700">
              {translate('earlierVersions', locale, { n: earlier.length })}
            </span>
          }
          showChevron
          accordionId={earlierId}
          isExpanded={showEarlier}
          onToggle={() => setShowEarlier((shown) => !shown)}
          isNested
        >
          {showEarlier && (
            <div className="divide-line divide-y">
              {earlier.map((entry, index) => (
                <div key={entry.id} className="py-4 first:pt-0 last:pb-0">
                  <EntryBlock
                    entry={entry}
                    heading={entryHeading(form, index + 1, locale)}
                    locale={locale}
                    reviewFor={isReviewer ? hofId : undefined}
                    area={form.area}
                    counts={false}
                    onWithdraw={withdraw}
                  />
                </div>
              ))}
            </div>
          )}
        </AccordionItem>
      )}
    </div>
  );
};

/**
 * One form the Hof hands in: where it stands, what to hand in, the form itself with the Hof
 * filled in, its area's documents, and what the Hof handed in with the Ressort's feedback. The
 * form is open until something is handed in, and behind a button after that. Kept mounted while
 * another form is shown, so what was typed survives a look at it; `hidden` takes it out of view.
 */
export const FormDetail: React.FC<{
  form: HofDashboardForm;
  progress: SubmissionProgress;
  hofId: string;
  /** A reviewer answers what the Hof handed in, and hands in nothing for it. */
  isReviewer: boolean;
  /** The documents of the form's area. */
  documents: HofDashboardDocument[];
  hidden: boolean;
  /** What else the Hof still has to hand in, offered once this is. */
  next: { title: string; onOpen: () => void } | undefined;
  /** Once what was under the reader is gone: handed in, or taken back. */
  onMoved: () => void;
  locale: Locale;
}> = ({ form, progress, hofId, isReviewer, documents, hidden, next, onMoved, locale }) => {
  const trpc = useTRPC();
  const first = form.entries.length === 0;
  // open until something is handed in. Its own state, since a colleague handing the form in
  // meanwhile must not take it from under whoever fills it in
  const [open, setOpen] = useState(first);
  // handed in here, and what was the newest before it: the dashboard that shows it loads after
  const [sent, setSent] = useState<{ after: string | undefined }>();
  const loaded = sent !== undefined && form.entries[0]?.id !== sent.after;
  const article = useRef<HTMLElement>(null);
  // whatever was typed, chosen or uploaded; the form keeps its values to itself
  const [touched, setTouched] = useState(false);
  const onTouched = useCallback(() => setTouched(true), []);
  const focusOnMount = useCallback(
    (notice: HTMLElement | null) => notice?.focus({ preventScroll: true }),
    [],
  );
  // said once: not on the next visit, nor once the Ressort has answered
  if (sent !== undefined && (hidden || (loaded && progress.gap === 'revision'))) {
    setSent(undefined);
  }
  const queryClient = useQueryClient();
  const titleId = useId();
  // a form of one section often repeats its name there, right under the title
  const block = useMemo((): HofDashboardForm['form'] => {
    const [section, ...more] = form.form.sections;
    if (
      section === undefined ||
      more.length > 0 ||
      section.formSection.sectionTitle !== form.title
    ) {
      return form.form;
    }
    return {
      ...form.form,
      sections: [{ ...section, formSection: { ...section.formSection, sectionTitle: '' } }],
    };
  }, [form.form, form.title]);
  const presetValues = useMemo(() => ({ [form.hofField]: hofId }), [form.hofField, hofId]);

  const revisionAsked = progress.gap === 'revision';
  const mayHandIn = !isReviewer && !form.closed && !form.finalized;
  useWarnBeforeLeaving(mayHandIn && open && touched);
  const hint = actionHint(form, locale);
  // what the Ressort wants changed is the thing to read first
  const feedback = form.entries
    .find(({ status }) => status === 'revisionRequired')
    ?.reviewLog.findLast(({ comment }) => comment !== undefined && comment !== '');

  return (
    <article
      ref={article}
      data-form={form.id}
      tabIndex={-1}
      hidden={hidden}
      aria-labelledby={titleId}
      className="@container space-y-6 p-5 outline-none focus-visible:ring-2 focus-visible:ring-green-600 focus-visible:ring-inset @xl:p-8"
    >
      <header className="space-y-2">
        <h3 id={titleId} className="font-heading text-heading text-2xl font-extrabold text-balance">
          {form.title}
        </h3>
        {/* what was just handed in is said below */}
        {sent === undefined && <ProgressLine progress={progress} locale={locale} />}
        {form.description !== undefined && form.description !== '' && (
          <p className="max-w-prose pt-1 text-base text-pretty whitespace-pre-line text-green-800">
            {form.description}
          </p>
        )}
      </header>

      {revisionAsked && !isReviewer && sent === undefined && feedback !== undefined && (
        <div className="bg-quiet max-w-3xl rounded-xl px-5 py-4">
          <p className="text-base whitespace-pre-line text-green-900">{feedback.comment}</p>
          <p className="mt-1 text-sm text-green-700">
            {[feedback.by, formatDay(feedback.at, locale)]
              .filter((part) => part !== '')
              .join(' · ')}
          </p>
        </div>
      )}

      {form.closed && form.deadline !== undefined && (
        <p className="bg-quiet rounded-xl px-5 py-4 text-sm text-green-800">
          {translate('formClosed', locale, { date: formatDate(form.deadline, locale) })}
        </p>
      )}

      {form.finalized && !isReviewer && (
        <p className="bg-quiet rounded-xl px-5 py-4 text-sm text-green-800">
          {translate('finalized', locale)}
        </p>
      )}

      {sent !== undefined && (
        <div
          ref={focusOnMount}
          tabIndex={-1}
          role="status"
          className="bg-tint flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl px-5 py-3 outline-none"
        >
          <p className="text-base font-semibold text-green-900">{translate('handedIn', locale)}</p>
          {next !== undefined && (
            <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={next.onOpen}>
              {translate('nextOpen', locale, { form: next.title })}
            </button>
          )}
        </div>
      )}

      {/* a further entry is the next thing to do, a further version is not */}
      {mayHandIn && !open && (sent === undefined || (loaded && form.mode === 'entries')) && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <button
            type="button"
            // once something is handed in, a new version is no longer the main thing to do,
            // unless the Ressort asked for it
            className={revisionAsked || first ? PRIMARY_BUTTON_CLASS : SECONDARY_BUTTON_CLASS}
            onClick={() => setOpen(true)}
          >
            {form.area === MATERIAL_AREA ? <ShoppingCart aria-hidden /> : <Upload aria-hidden />}
            {translate(revisionAsked ? 'revise' : actionLabel(form), locale)}
          </button>
          {hint !== undefined && !revisionAsked && (
            <p className="max-w-md text-sm text-pretty text-green-700">{hint}</p>
          )}
        </div>
      )}

      {mayHandIn && open && (
        <div className={cn('max-w-3xl space-y-2', !first && 'border-line border-y py-5')}>
          <EarlierAnswersContext.Provider value={form.earlierAnswers}>
            <FormBlock
              form={block}
              withBorder={false}
              presetValues={presetValues}
              initialValues={form.initialValues}
              onTouched={onTouched}
              cancel={
                first ? undefined : (
                  <button
                    type="button"
                    className={SECONDARY_BUTTON_CLASS}
                    onClick={() => {
                      setOpen(false);
                      setTouched(false);
                    }}
                  >
                    {translate('cancel', locale)}
                  </button>
                )
              }
              onSubmitted={() => {
                setOpen(false);
                setTouched(false);
                setSent({ after: form.entries[0]?.id });
                onMoved();
                void queryClient.invalidateQueries(
                  trpc.hofDashboard.getHofDashboard.queryFilter({ hofId }),
                );
                void queryClient.invalidateQueries(trpc.hofDashboard.getAuditLogList.pathFilter());
              }}
            />
          </EarlierAnswersContext.Provider>
        </div>
      )}

      {(isReviewer || !first) && (
        <section className="space-y-3">
          <SectionHeading>{translate(submissionsTitle(form, isReviewer), locale)}</SectionHeading>
          <Submissions
            form={form}
            hofId={hofId}
            isReviewer={isReviewer}
            onWithdrawn={() => {
              setSent(undefined);
              onMoved();
              article.current?.focus({ preventScroll: true });
            }}
            quoted={revisionAsked && !isReviewer ? feedback?.comment : undefined}
            locale={locale}
          />
        </section>
      )}
      {documents.length > 0 && (
        <section className="space-y-2">
          <SectionHeading>{translate('formDocuments', locale)}</SectionHeading>
          <DocumentLinks documents={documents} locale={locale} />
        </section>
      )}
    </article>
  );
};
