'use client';
import type {
  MaterialOrderForm,
  MaterialOrderItem,
  MaterialOrderOfHof,
  MaterialOrderVersion,
} from '@/features/hof-dashboard/api/material-orders';
import {
  EntryStanding,
  LABEL_CLASS,
  Panel,
  SECONDARY_BUTTON_CLASS,
} from '@/features/hof-dashboard/components/dashboard-ui';
import { EntryReview } from '@/features/hof-dashboard/components/entry-review';
import { Timeline } from '@/features/hof-dashboard/components/review-timeline';
import { MATERIAL_AREA } from '@/features/hof-dashboard/constants';
import { useReloadReviews } from '@/features/hof-dashboard/hooks/use-reload-reviews';
import { formatDay, formatNumber, translate } from '@/features/hof-dashboard/texts';
import { notifyFailure } from '@/features/hof-dashboard/utils/notify-failure';
import { reviewSteps, type TimelineStep } from '@/features/hof-dashboard/utils/review-steps';
import { useTRPC } from '@/trpc/client';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { ChevronLeft } from 'lucide-react';
import type React from 'react';
import { useEffect, useRef, type RefObject } from 'react';

import { useMutation } from '@tanstack/react-query';

/** One line of the order: what the Hof ordered now, and before. */
interface OrderLine {
  item: MaterialOrderItem;
  quantity: number;
  previous: number | undefined;
}

/** The lines of the newest version and those it dropped, in the form's order. */
const orderLines = (
  form: MaterialOrderForm,
  current: Record<string, number>,
  previous: Record<string, number> | undefined,
): OrderLine[] =>
  form.items.flatMap((item): OrderLine[] => {
    const quantity = current[item.id] ?? 0;
    const before = previous === undefined ? undefined : (previous[item.id] ?? 0);
    return quantity === 0 && (before ?? 0) === 0 ? [] : [{ item, quantity, previous: before }];
  });

/** What changed from one version to the next, one line per change. */
const changesOf = (
  form: MaterialOrderForm,
  version: MaterialOrderVersion,
  previous: MaterialOrderVersion | undefined,
  locale: Locale,
): string[] => {
  if (previous === undefined) {
    return [translate('positionsOrdered', locale, { n: Object.keys(version.quantities).length })];
  }
  const changes = orderLines(form, version.quantities, previous.quantities)
    .filter((line) => line.quantity !== line.previous)
    .map(
      (line) =>
        `${line.item.name}: ${formatNumber(line.previous ?? 0, locale)} → ${formatNumber(line.quantity, locale)}`,
    );
  const remarks = (entry: MaterialOrderVersion): string =>
    JSON.stringify(entry.remarks.map((remark) => remark.text));
  if (remarks(version) !== remarks(previous)) changes.push(translate('remarksChanged', locale));
  return changes;
};

/**
 * The order's history, oldest first: every version handed in, and every answer of the Ressort.
 * What the newest one changed stands in the list above it.
 */
const historyOf = (
  form: MaterialOrderForm,
  versions: readonly MaterialOrderVersion[],
  locale: Locale,
): TimelineStep[] => {
  const oldestFirst = versions.toReversed();
  return oldestFirst
    .flatMap((version, index): TimelineStep[] => [
      {
        at: version.submittedAt,
        title: translate('versionHandedIn', locale, { n: index + 1 }),
        by: translate('hof', locale),
        lines:
          index === oldestFirst.length - 1
            ? []
            : changesOf(form, version, oldestFirst[index - 1], locale),
        quote: undefined,
        tone: 'version',
      },
      ...reviewSteps(version.reviewLog, locale),
    ])
    .toSorted((a, b) => a.at.localeCompare(b.at));
};

/** The change of a line as a signed number, or that it is new. */
const changeLabel = (line: OrderLine, locale: Locale): string | undefined => {
  if (line.previous === undefined || line.previous === line.quantity) return undefined;
  if (line.previous === 0) return translate('newLine', locale);
  const difference = line.quantity - line.previous;
  return `${difference > 0 ? '+' : '−'}${formatNumber(Math.abs(difference), locale)}`;
};

/** An order confirmed and final, with the way back; the Hof can hand in a new version then. */
const Confirmed: React.FC<{ hofId: string; version: MaterialOrderVersion; locale: Locale }> = ({
  hofId,
  version,
  locale,
}) => {
  const trpc = useTRPC();
  const reload = useReloadReviews();
  const mutation = useMutation(trpc.hofDashboard.updateSubmissionReview.mutationOptions());
  const reopen = async (): Promise<void> => {
    try {
      await mutation.mutateAsync({ hofId, submissionId: version.id, final: false });
    } catch {
      notifyFailure(locale, 'reviewFailed');
    }
    await reload(hofId);
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-base text-green-800">{translate('orderConfirmed', locale)}</p>
      <button
        type="button"
        className={SECONDARY_BUTTON_CLASS}
        disabled={mutation.isPending}
        onClick={() => void reopen()}
      >
        {translate('reopen', locale)}
      </button>
    </div>
  );
};

/** The Ressort's answer on one order, as in the inbox. */
const Review: React.FC<{
  hof: MaterialOrderOfHof;
  version: MaterialOrderVersion;
  oneOfMany: boolean;
  draft: string;
  onDraft: (text: string) => void;
  locale: Locale;
}> = ({ hof, version, oneOfMany, draft, onDraft, locale }) =>
  version.status === 'accepted' && version.final ? (
    <Confirmed hofId={hof.hofId} version={version} locale={locale} />
  ) : (
    <EntryReview
      entry={version}
      name={hof.hofName}
      hofId={hof.hofId}
      area={MATERIAL_AREA}
      // one accepted but open again waits for the word that it is final
      waits={version.status !== 'revisionRequired'}
      canFinalize={!oneOfMany}
      oneOfMany={oneOfMany}
      draft={draft}
      onDraft={onDraft}
      locale={locale}
    />
  );

/** What was ordered, section by section, with what changed from the version before. */
const Lines: React.FC<{
  form: MaterialOrderForm;
  version: MaterialOrderVersion;
  previous: MaterialOrderVersion | undefined;
  locale: Locale;
}> = ({ form, version, previous, locale }) => {
  const sections: { section: string | undefined; lines: OrderLine[] }[] = [];
  for (const line of orderLines(form, version.quantities, previous?.quantities)) {
    const last = sections.at(-1);
    if (last !== undefined && last.section === line.item.section) last.lines.push(line);
    else sections.push({ section: line.item.section, lines: [line] });
  }
  return (
    <table className="w-full text-base">
      <thead className="sr-only">
        <tr>
          <th scope="col">{translate('material', locale)}</th>
          {previous !== undefined && <th scope="col">{translate('change', locale)}</th>}
          <th scope="col">{translate('hofOrdered', locale)}</th>
        </tr>
      </thead>
      {sections.map(({ section, lines }, index) => (
        <tbody key={section ?? `section-${index}`} className="divide-line divide-y">
          {section !== undefined && (
            <tr>
              <th
                scope="colgroup"
                colSpan={previous === undefined ? 2 : 3}
                className={cn(LABEL_CLASS, 'pb-1 text-left', index > 0 && 'pt-4')}
              >
                {section}
              </th>
            </tr>
          )}
          {lines.map((line) => {
            const removed = line.quantity === 0;
            return (
              <tr key={line.item.id} className={removed ? 'text-green-500' : 'text-green-900'}>
                <th
                  scope="row"
                  className={cn('py-2 text-left font-normal', removed && 'line-through')}
                >
                  {line.item.name}
                </th>
                {previous !== undefined && (
                  <td className="px-3 py-2 text-right text-sm font-semibold text-amber-800 tabular-nums">
                    {removed ? translate('removedLine', locale) : changeLabel(line, locale)}
                  </td>
                )}
                <td
                  className={cn(
                    'py-2 text-right font-semibold tabular-nums',
                    removed && 'line-through',
                  )}
                >
                  {formatNumber(removed ? (line.previous ?? 0) : line.quantity, locale)}
                </td>
              </tr>
            );
          })}
        </tbody>
      ))}
    </table>
  );
};

/** One order that counts: where it stands, what it holds, how it came about, and the answer. */
const Order: React.FC<{
  form: MaterialOrderForm;
  hof: MaterialOrderOfHof;
  version: MaterialOrderVersion;
  /** The version it replaced. */
  previous: MaterialOrderVersion | undefined;
  history: readonly TimelineStep[];
  /** Set where the Hof's orders count beside each other. */
  heading: string | undefined;
  draft: string;
  onDraft: (text: string) => void;
  locale: Locale;
}> = ({ form, hof, version, previous, history, heading, draft, onDraft, locale }) => (
  <section className="space-y-6" aria-label={heading}>
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      {heading !== undefined && (
        <h3 className="text-base font-semibold text-green-900">{heading}</h3>
      )}
      <EntryStanding status={version.status} locale={locale} />
      <span className="text-sm text-green-700">
        {formatDay(version.submittedAt, locale, 'long')}
      </span>
    </div>
    <Lines form={form} version={version} previous={previous} locale={locale} />
    {version.remarks.length > 0 && (
      <dl className="space-y-2">
        {version.remarks.map((remark) => (
          <div key={remark.label}>
            <dt className="text-sm text-green-700">{remark.label}</dt>
            <dd className="text-base whitespace-pre-line text-green-900">{remark.text}</dd>
          </div>
        ))}
      </dl>
    )}
    {history.length > 1 && (
      <section className="space-y-3">
        <h4 className="text-base font-semibold text-green-900">{translate('history', locale)}</h4>
        <Timeline steps={history} locale={locale} />
      </section>
    )}
    <Review
      hof={hof}
      version={version}
      oneOfMany={heading !== undefined}
      draft={draft}
      onDraft={onDraft}
      locale={locale}
    />
  </section>
);

/** Moves the focus to the order's title when it opens. */
const useFocusTitle = (title: RefObject<HTMLElement | null>): void => {
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, [title]);
};

/**
 * One Hof's material order, for the Ressort: of a form of versions the newest with what it
 * changed, of one of entries each of them.
 */
export const MaterialOrderReview: React.FC<{
  form: MaterialOrderForm;
  hof: MaterialOrderOfHof;
  drafts: Readonly<Record<string, string>>;
  onDraft: (submissionId: string, text: string) => void;
  onBack: () => void;
  onOpenInDashboard: () => void;
  locale: Locale;
}> = ({ form, hof, drafts, onDraft, onBack, onOpenInDashboard, locale }) => {
  const [current, previous] = hof.versions;
  const title = useRef<HTMLHeadingElement>(null);
  useFocusTitle(title);
  const shared = (
    version: MaterialOrderVersion,
  ): { draft: string; onDraft: (text: string) => void } => ({
    draft: drafts[version.id] ?? '',
    onDraft: (text) => onDraft(version.id, text),
  });

  return (
    <div className="max-w-3xl space-y-3">
      <button
        type="button"
        className="-ml-2 inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-lg px-2 text-base font-semibold text-green-700 hover:text-green-900 focus-visible:outline-2 focus-visible:outline-green-600"
        onClick={onBack}
      >
        <ChevronLeft aria-hidden className="h-5 w-5" />
        {translate('allMaterialOrders', locale)}
      </button>
      <Panel className="@container space-y-6 @xl:p-8">
        <header>
          <h2
            ref={title}
            tabIndex={-1}
            className="font-heading text-heading text-2xl font-extrabold text-balance outline-none"
          >
            {hof.hofName}
          </h2>
          <p className="pt-1 text-base text-green-700">{form.title}</p>
          <button
            type="button"
            className="-mx-2 inline-flex min-h-11 cursor-pointer items-center rounded-lg px-2 text-base font-semibold text-green-900 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-green-600"
            onClick={onOpenInDashboard}
          >
            {translate('openInHof', locale)}
          </button>
        </header>

        {current === undefined && (
          <p className="text-base text-green-700">
            {translate('noOrderYet', locale, { hof: hof.hofName })}
          </p>
        )}
        {current !== undefined && form.mode === 'versions' && (
          <Order
            key={current.id}
            form={form}
            hof={hof}
            version={current}
            previous={previous}
            history={historyOf(form, hof.versions, locale)}
            heading={undefined}
            {...shared(current)}
            locale={locale}
          />
        )}
        {form.mode === 'entries' && (
          <div className="divide-line divide-y">
            {hof.versions.map((version, index) => (
              <div key={version.id} className="py-6 first:pt-0 last:pb-0">
                <Order
                  form={form}
                  hof={hof}
                  version={version}
                  previous={undefined}
                  history={[
                    {
                      at: version.submittedAt,
                      title: translate('handedIn', locale),
                      by: translate('hof', locale),
                      lines: [],
                      quote: undefined,
                      tone: 'version',
                    },
                    ...reviewSteps(version.reviewLog, locale),
                  ]}
                  heading={translate('orderEntry', locale, { n: hof.versions.length - index })}
                  {...shared(version)}
                  locale={locale}
                />
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
};
