import { Card } from '@/components/ui/card';
import { FormRow } from '@/features/hof-dashboard/components/form-row';
import {
  HOF_ENTRY_STATUS_LABELS,
  type HofDashboardAreaInfo,
} from '@/features/hof-dashboard/constants';
import {
  formatCountdown,
  formatDay,
  translate,
  translateCount,
} from '@/features/hof-dashboard/texts';
import {
  groupByDeadline,
  type FormWithProgress,
} from '@/features/hof-dashboard/utils/hof-timeline';
import { isOpen } from '@/features/hof-dashboard/utils/submission-progress';
import { waitingEntries } from '@/features/hof-dashboard/utils/waiting-entries';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';
import { useId } from 'react';

/** A group of the list: what it is, such as until when, and its forms as one card. */
const Group: React.FC<{
  title: string;
  detail?: string | undefined;
  overdue?: boolean;
  showStanding?: boolean;
  /** Says the date a form is due on its row. */
  showDue?: boolean;
  /** Beside the title, such as a reviewer's way to accept all of it. */
  action?: React.ReactNode;
  entries: readonly FormWithProgress[];
  areas: readonly HofDashboardAreaInfo[];
  onOpen: (formId: string) => void;
  locale: Locale;
}> = ({
  title,
  detail,
  overdue = false,
  showStanding = true,
  showDue = false,
  action,
  entries,
  areas,
  onOpen,
  locale,
}) => {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-base">
        <h3 id={headingId} className="font-semibold text-green-900 tabular-nums">
          {title}
        </h3>
        {detail !== undefined && (
          <span
            className={cn('text-sm', overdue ? 'text-danger-text font-semibold' : 'text-green-700')}
          >
            {detail}
          </span>
        )}
        {action}
      </div>
      <Card as="ul" divided className="overflow-clip">
        {entries.map((entry) => (
          <FormRow
            key={entry.form.id}
            entry={entry}
            area={areas.find((area) => area.id === entry.form.area)}
            showStanding={showStanding}
            detail={
              showDue && entry.progress.deadline !== undefined
                ? translate('dueOn', locale, {
                    date: formatDay(entry.progress.deadline, locale, 'long'),
                  })
                : undefined
            }
            onOpen={() => onOpen(entry.form.id)}
            locale={locale}
          />
        ))}
      </Card>
    </section>
  );
};

/**
 * Everything the Hof hands in as one list: what is open by the day it is due, then what is
 * closed and what is done. A row opens its form.
 */
export const FormListView: React.FC<{
  entries: readonly FormWithProgress[];
  areas: readonly HofDashboardAreaInfo[];
  onOpen: (formId: string) => void;
  locale: Locale;
}> = ({ entries, areas, onOpen, locale }) => {
  const open = entries.filter(({ progress }) => isOpen(progress)).length;
  const closed = entries.filter(({ progress }) => progress.state === 'closed');
  const done = entries.filter(({ progress }) => progress.state === 'done');
  const shared = { areas, onOpen, locale };

  return (
    <div className="max-w-3xl space-y-6">
      <h2 className="font-heading text-heading text-2xl font-extrabold">
        {open === 0
          ? translate('allDone', locale)
          : translateCount(open, 'openCountOne', 'openCountMany', locale)}
      </h2>
      {groupByDeadline(entries).map(({ deadline, daysLeft, forms }) => (
        <Group
          key={daysLeft ?? 'none'}
          title={
            deadline === undefined
              ? translate('noDeadline', locale)
              : formatDay(deadline, locale, 'long')
          }
          detail={daysLeft === undefined ? undefined : formatCountdown(daysLeft, locale)}
          overdue={daysLeft !== undefined && daysLeft < 0}
          entries={forms}
          {...shared}
        />
      ))}
      {closed.length > 0 && (
        <Group
          title={translate('gapClosed', locale)}
          showStanding={false}
          entries={closed}
          {...shared}
        />
      )}
      {done.length > 0 && (
        <Group title={translate('doneGroup', locale)} entries={done} {...shared} />
      )}
    </div>
  );
};

/**
 * The same for a reviewer, by what is theirs to do: what waits for an answer, what is with the
 * Hof, and what is done.
 */
export const ReviewListView: React.FC<{
  entries: readonly FormWithProgress[];
  areas: readonly HofDashboardAreaInfo[];
  onOpen: (formId: string) => void;
  /** Accepts all that waits. */
  acceptAll: React.ReactNode;
  locale: Locale;
}> = ({ entries, areas, onOpen, acceptAll, locale }) => {
  const waiting: FormWithProgress[] = [];
  const toRevise: FormWithProgress[] = [];
  const closed: FormWithProgress[] = [];
  const done: FormWithProgress[] = [];
  for (const entry of entries) {
    const { gap, state } = entry.progress;
    if (waitingEntries(entry.form).length > 0) waiting.push(entry);
    else if (gap === 'revision') toRevise.push(entry);
    else if (state === 'closed') closed.push(entry);
    else if (state === 'done') done.push(entry);
  }
  const missing = groupByDeadline(
    entries.filter(
      ({ form, progress }) => progress.gap === 'missing' && waitingEntries(form).length === 0,
    ),
  ).flatMap(({ forms }) => forms);
  const count = waiting.reduce((sum, { form }) => sum + waitingEntries(form).length, 0);
  const shared = { areas, onOpen, showStanding: false, locale };

  return (
    <div className="max-w-3xl space-y-6">
      <h2 className="font-heading text-heading text-2xl font-extrabold">
        {count === 0
          ? translate('nothingToReview', locale)
          : translateCount(count, 'toReviewOne', 'toReviewMany', locale)}
      </h2>
      {waiting.length > 0 && (
        <Group
          title={translate('filterToReview', locale)}
          action={acceptAll}
          entries={waiting}
          {...shared}
        />
      )}
      {toRevise.length > 0 && (
        <Group
          title={HOF_ENTRY_STATUS_LABELS.revisionRequired[locale]}
          showDue
          entries={toRevise}
          {...shared}
        />
      )}
      {missing.length > 0 && (
        <Group title={translate('legendMissing', locale)} showDue entries={missing} {...shared} />
      )}
      {closed.length > 0 && (
        <Group title={translate('gapClosed', locale)} entries={closed} {...shared} />
      )}
      {done.length > 0 && (
        <Group title={HOF_ENTRY_STATUS_LABELS.accepted[locale]} entries={done} {...shared} />
      )}
    </div>
  );
};
