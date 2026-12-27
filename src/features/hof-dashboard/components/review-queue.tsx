'use client';

import type { ReviewQueueForm, ReviewQueueItem } from '@/features/hof-dashboard/api/review-queue';
import { ListSkeleton } from '@/features/hof-dashboard/components/dashboard-skeleton';
import { Panel, SECONDARY_BUTTON_CLASS } from '@/features/hof-dashboard/components/dashboard-ui';
import { EntryAnswers } from '@/features/hof-dashboard/components/entry-answers';
import { RetryMessage } from '@/features/hof-dashboard/components/retry-message';
import { ReviewAnswer } from '@/features/hof-dashboard/components/review-answer';
import { EntryTimeline } from '@/features/hof-dashboard/components/review-timeline';
import { useHofDashboard } from '@/features/hof-dashboard/hooks/use-hof-dashboard';
import { translate, translateCount } from '@/features/hof-dashboard/texts';
import { daysUntil } from '@/features/hof-dashboard/utils/submission-progress';
import { useTRPC } from '@/trpc/client';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { ChevronLeft } from 'lucide-react';
import type React from 'react';
import { useEffect, useRef, useState, type RefObject } from 'react';

import { useQuery } from '@tanstack/react-query';

/** How long something waits, in whole days. */
const daysWaiting = (item: ReviewQueueItem): number =>
  Math.max(0, -daysUntil(item.submittedAt, new Date()));

const waitingFor = (item: ReviewQueueItem, locale: Locale): string => {
  const days = daysWaiting(item);
  return days === 0
    ? translate('today', locale)
    : translateCount(days, 'dayOne', 'dayMany', locale);
};

const waitingSince = (item: ReviewQueueItem, locale: Locale): string => {
  const days = daysWaiting(item);
  return days === 0
    ? translate('sinceToday', locale)
    : translateCount(days, 'sinceDayOne', 'sinceDays', locale);
};

/** What sticks to the top of the page, for what sticks below it. */
const BELOW_BARS =
  '@min-[820px]/dashboard:top-[calc(var(--app-header-height)+var(--page-bar-height,0px)+var(--offline-banner-height,0px))] @min-[820px]/dashboard:max-h-[calc(100dvh-var(--app-header-height)-var(--page-bar-height,0px)-var(--offline-banner-height,0px))] @min-[820px]/dashboard:self-start';

/** Moves the focus to the title of a submission somebody asked for, once, when it opens. */
const useFocusOnOpen = (title: RefObject<HTMLElement | null>, asked: boolean): void => {
  const askedOnOpen = useRef(asked);
  useEffect(() => {
    if (askedOnOpen.current) title.current?.focus({ preventScroll: true });
  }, [title]);
};

/** Loads the Hof again when the inbox lists a submission its older data does not hold yet. */
const useCatchUp = (behind: boolean, refetch: () => unknown): void => {
  const latest = useRef(refetch);
  useEffect(() => {
    latest.current = refetch;
  });
  useEffect(() => {
    if (behind) latest.current();
  }, [behind]);
};

/** One submission in full, with the reviewer's answer under it. */
const Submission: React.FC<{
  form: ReviewQueueForm;
  item: ReviewQueueItem;
  /** When the inbox that lists it was loaded. */
  listedAt: number;
  draft: string;
  onDraft: (text: string) => void;
  onDone: () => void;
  onOpenHof: () => void;
  /** Somebody chose it, rather than it being the first. */
  asked: boolean;
  locale: Locale;
}> = ({ form, item, listedAt, draft, onDraft, onDone, onOpenHof, asked, locale }) => {
  const dashboard = useHofDashboard(item.hof.id, false, locale);
  const title = useRef<HTMLHeadingElement>(null);
  useFocusOnOpen(title, asked);
  const dashboardForm = dashboard.data?.forms.find((candidate) => candidate.id === form.id);
  const index = dashboardForm?.entries.findIndex((candidate) => candidate.id === item.id) ?? -1;
  const entry = dashboardForm?.entries[index];
  const behind =
    dashboard.data !== undefined && entry === undefined && dashboard.dataUpdatedAt < listedAt;
  useCatchUp(behind, dashboard.refetch);
  const loading =
    dashboard.isLoading ||
    (entry === undefined && dashboard.isFetching) ||
    (behind && !dashboard.isError);
  // of versions only the newest is answered: the Hof may have handed in another one meanwhile
  const counts = entry !== undefined && (dashboardForm?.mode === 'entries' || index === 0);
  const waits = counts && (entry.status === 'submitted' || entry.status === 'inReview');
  // the one that names the submission is its title already
  const answers = entry?.answers.filter(
    (answer) => answer.kind !== 'text' || answer.text.trim() !== item.title,
  );

  return (
    <article
      className={cn(
        '@container space-y-5 p-5 @xl:p-8',
        // or the page would end here for the moment it takes
        loading && 'min-h-dvh',
      )}
      aria-busy={loading}
    >
      <header>
        <h2
          ref={title}
          tabIndex={-1}
          className="font-heading text-heading text-2xl font-extrabold text-balance outline-none"
        >
          {item.title ?? item.hof.name}
        </h2>
        <p className="pt-1 text-base text-green-700">
          {item.title === undefined ? form.title : item.hof.name} · {waitingSince(item, locale)}
        </p>
        <button
          type="button"
          className="-mx-2 inline-flex min-h-11 cursor-pointer items-center rounded-lg px-2 text-base font-semibold text-green-900 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-green-600"
          onClick={onOpenHof}
        >
          {translate('openInHof', locale)}
        </button>
      </header>
      {loading && <p className="text-green-700">{translate('loading', locale)}</p>}
      {dashboard.isError && !loading && (
        <button
          type="button"
          className={SECONDARY_BUTTON_CLASS}
          onClick={() => void dashboard.refetch()}
        >
          {translate('retry', locale)}
        </button>
      )}
      {dashboard.data !== undefined && !loading && !dashboard.isError && !waits && (
        <Gone onNext={onDone} locale={locale} />
      )}
      {waits && answers !== undefined && (
        <>
          {answers.length > 0 ? (
            <EntryAnswers answers={answers} locale={locale} />
          ) : (
            item.title === undefined && (
              <p className="text-base text-green-700">{translate('noAnswers', locale)}</p>
            )
          )}
          {entry.reviewLog.length > 0 && <EntryTimeline entry={entry} locale={locale} />}
          <ReviewAnswer
            hofId={item.hof.id}
            submissionId={item.id}
            area={form.area}
            final={entry.final}
            name={item.title ?? item.hof.name}
            draft={draft}
            onDraft={onDraft}
            onDone={onDone}
            locale={locale}
          />
        </>
      )}
    </article>
  );
};

/** In place of a submission that no longer waits, whoever answered it or took it back. */
const Gone: React.FC<{ onNext: () => void; locale: Locale }> = ({ onNext, locale }) => (
  <div className="space-y-3" role="status">
    <p className="text-base text-green-900">{translate('alreadyAnswered', locale)}</p>
    <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={onNext}>
      {translate('nextSubmission', locale)}
    </button>
  </div>
);

/** A submission and the form it belongs to. */
interface Shown {
  form: ReviewQueueForm;
  item: ReviewQueueItem;
}

/** Without the submissions answered here, which the server may still list for a moment. */
const withoutAnswered = (
  forms: readonly ReviewQueueForm[],
  answered: Readonly<Record<string, number>>,
  listedAt: number,
): ReviewQueueForm[] =>
  forms
    .map((form) => ({
      ...form,
      items: form.items.filter(({ id }) => (answered[id] ?? 0) < listedAt),
    }))
    .filter((form) => form.items.length > 0);

/** What was typed as a comment, by submission. */
export type ReviewDrafts = Readonly<Record<string, string>>;

/**
 * Starts what is open at its top, on a phone by the page, and beside the list keeps its row in
 * the part of the list that is on screen.
 */
const useFollowChosen = (
  list: RefObject<HTMLElement | null>,
  detail: RefObject<HTMLElement | null>,
  id: string | undefined,
): void => {
  useEffect(() => {
    const box = list.current;
    const pane = detail.current;
    if (id === undefined || box === null || pane === null) return;
    pane.scrollTo({ top: 0 });
    // only one of the two is there on a phone
    if (box.offsetParent === null) {
      pane.scrollIntoView();
      return;
    }
    const row = box.querySelector<HTMLElement>(`[data-item="${CSS.escape(id)}"]`);
    if (row === null || pane.offsetParent === null) return;
    const { top, bottom } = box.getBoundingClientRect();
    const place = row.getBoundingClientRect();
    // below the heading of its form, which sticks to the top of the list
    const under = top + 56;
    if (place.top < under || place.bottom > Math.min(bottom, globalThis.innerHeight)) {
      box.scrollBy({ top: place.top - under });
    }
  }, [list, detail, id]);
};

/**
 * What waits for the Ressort, as an inbox: form by form, the longest waiting first, the chosen
 * submission beside the list. Once answered, the next one opens. The address names the chosen
 * one, so on a phone the back button returns to the list.
 */
export const ReviewQueue: React.FC<{
  chosenId: string | undefined;
  onChoose: (submissionId?: string) => void;
  onOpenHof: (hofId: string, form: { id: string }) => void;
  drafts: ReviewDrafts;
  onDraft: (submissionId: string, text: string) => void;
  locale: Locale;
}> = ({ chosenId, onChoose, onOpenHof, drafts, onDraft, locale }) => {
  const trpc = useTRPC();
  const queue = useQuery(
    trpc.hofDashboard.getReviewQueueList.queryOptions(
      { locale },
      {
        staleTime: 30_000,
        refetchOnMount: true,
        refetchOnWindowFocus: true,
        meta: { persist: false },
      },
    ),
  );
  // when each was answered here: a list loaded before that still holds it
  const [answered, setAnswered] = useState<Readonly<Record<string, number>>>({});
  // the submission on screen, which stays there when a reload no longer lists it
  const [shown, setShown] = useState<Shown>();
  // what the address names by the time an answer arrives; undefined once the inbox is left
  const live = useRef<{ chosenId: string | undefined } | undefined>(undefined);
  useEffect(() => {
    live.current = { chosenId };
    return (): void => {
      live.current = undefined;
    };
  }, [chosenId]);
  const list = useRef<HTMLDivElement>(null);
  const detail = useRef<HTMLDivElement>(null);

  const forms = withoutAnswered(queue.data ?? [], answered, queue.dataUpdatedAt);
  const all = forms.flatMap((form) => form.items.map((item): Shown => ({ form, item })));
  const listed = all.find(({ item }) => item.id === chosenId);
  const kept = shown?.item.id === chosenId ? shown : undefined;
  // beside the list one is always open; a phone shows the list until one is chosen
  const current = chosenId === undefined ? all[0] : (listed ?? kept);
  useFollowChosen(list, detail, current?.item.id);
  const following = current && all[all.findIndex(({ item }) => item.id === current.item.id) + 1];
  // loaded ahead, so the next one is there when this is answered
  useHofDashboard(following?.item.hof.id ?? current?.item.hof.id ?? '', false, locale, {
    enabled: following !== undefined,
  });

  if (queue.isLoading) return <ListSkeleton locale={locale} />;
  if (queue.data === undefined) {
    return <RetryMessage locale={locale} onRetry={() => void queue.refetch()} />;
  }
  if (all.length === 0 && current === undefined) {
    return (
      <Panel>
        <p className="text-base text-green-700">{translate('nothingToReview', locale)}</p>
      </Panel>
    );
  }

  const choose = (next: Shown): void => {
    setShown(next);
    onChoose(next.item.id);
  };
  const done = ({ item }: Shown): void => {
    const index = all.findIndex((candidate) => candidate.item.id === item.id);
    const next = all[index + 1] ?? all[index - 1];
    setAnswered((times) => ({ ...times, [item.id]: Date.now() }));
    onDraft(item.id, '');
    // somebody who moved on meanwhile is not called back
    const now = live.current;
    if (now === undefined || (now.chosenId !== item.id && now.chosenId !== chosenId)) return;
    if (next === undefined) onChoose();
    else choose(next);
  };
  const backToList = (): void => {
    onChoose();
    requestAnimationFrame(() =>
      list.current
        ?.querySelector<HTMLElement>(`[data-item="${CSS.escape(current?.item.id ?? '')}"]`)
        ?.focus(),
    );
  };

  return (
    <Panel className="overflow-clip p-0 @min-[820px]/dashboard:grid @min-[820px]/dashboard:grid-cols-[20rem_minmax(0,1fr)] @xl:p-0">
      <div
        ref={list}
        className={cn(
          'border-line relative @min-[820px]/dashboard:sticky @min-[820px]/dashboard:block @min-[820px]/dashboard:overflow-y-auto @min-[820px]/dashboard:border-r',
          BELOW_BARS,
          chosenId !== undefined && 'hidden',
        )}
      >
        {forms.map((form) => (
          <section key={form.id} aria-label={form.title}>
            <h3 className="bg-page border-line sticky top-0 z-10 flex min-h-11 items-center justify-between gap-3 border-b px-5 text-base font-semibold text-green-900 not-first:border-t @xl:px-6">
              <span className="min-w-0 truncate">{form.title}</span>
              <span className="font-normal text-green-700 tabular-nums">{form.items.length}</span>
            </h3>
            <ul className="divide-line divide-y">
              {form.items.map((item) => {
                const isCurrent = item.id === current?.item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      data-item={item.id}
                      aria-current={isCurrent ? 'true' : undefined}
                      className={cn(
                        'grid min-h-12 w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 px-5 py-2.5 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-green-600 @xl:px-6',
                        isCurrent ? '@min-[820px]/dashboard:bg-tint' : 'hover:bg-gray-50',
                      )}
                      onClick={() => choose({ form, item })}
                    >
                      <span className="text-base leading-snug font-medium text-green-900">
                        {item.title ?? item.hof.name}
                      </span>
                      <span className="text-sm text-green-700 tabular-nums">
                        {waitingFor(item, locale)}
                      </span>
                      {item.title !== undefined && (
                        <span className="text-sm text-green-700">{item.hof.name}</span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      <div
        ref={detail}
        className={cn(
          'min-w-0 scroll-mt-[calc(var(--app-header-height)+var(--page-bar-height,0px)+var(--offline-banner-height,0px)+8px)] @min-[820px]/dashboard:sticky @min-[820px]/dashboard:block @min-[820px]/dashboard:overflow-y-auto',
          BELOW_BARS,
          chosenId === undefined && 'hidden',
        )}
      >
        <button
          type="button"
          className="inline-flex min-h-12 cursor-pointer items-center gap-1 px-3 pt-2 text-base font-semibold text-green-700 @min-[820px]/dashboard:hidden"
          onClick={backToList}
        >
          <ChevronLeft aria-hidden className="h-5 w-5" />
          {translate('filterToReview', locale)}
        </button>
        {current === undefined ? (
          <div className="p-5 @xl:p-8">
            <Gone onNext={() => onChoose()} locale={locale} />
          </div>
        ) : (
          <div className="max-w-3xl">
            <Submission
              key={current.item.id}
              form={current.form}
              item={current.item}
              listedAt={queue.dataUpdatedAt}
              draft={drafts[current.item.id] ?? ''}
              onDraft={(text) => {
                onDraft(current.item.id, text);
                // a reload must not swap what is being answered for what became the first
                if (chosenId === undefined) choose(current);
              }}
              onDone={() => done(current)}
              onOpenHof={() => {
                // so the way back finds it again
                if (chosenId === undefined) choose(current);
                onOpenHof(current.item.hof.id, { id: current.form.id });
              }}
              asked={chosenId !== undefined}
              locale={locale}
            />
          </div>
        )}
      </div>
    </Panel>
  );
};
