import { Card } from '@/components/ui/card';
import type { HofDashboardDeadline } from '@/features/hof-dashboard/api/hof-dashboard-data';
import { PRIMARY_BUTTON_CLASS, standingOf } from '@/features/hof-dashboard/components/dashboard-ui';
import { FormRow } from '@/features/hof-dashboard/components/form-row';
import {
  formatCountdown,
  formatDay,
  translate,
  translateCount,
} from '@/features/hof-dashboard/texts';
import {
  timelineOf,
  type FormWithProgress,
  type TimelineDay,
} from '@/features/hof-dashboard/utils/hof-timeline';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { ChevronRight } from 'lucide-react';
import type React from 'react';

type Tone = 'done' | 'now' | 'overdue' | 'open' | 'closed' | 'far';

const DOT: Record<Tone, string> = {
  done: 'bg-conveniat-green border-conveniat-green',
  now: 'border-live bg-live',
  overdue: 'border-danger bg-danger',
  open: 'border-rail-node bg-page',
  closed: 'border-rail-node bg-rail-node',
  far: 'border-rail bg-page',
};

/** One step: its day, its place on the rail, and what it is about. */
const Step: React.FC<{
  label: string;
  tone: Tone;
  last?: boolean;
  children: React.ReactNode;
}> = ({ label, tone, last = false, children }) => (
  <li
    aria-current={tone === 'now' ? 'date' : undefined}
    className="grid grid-cols-[5.25rem_1rem_minmax(0,1fr)] gap-x-3 @xl:grid-cols-[6rem_1rem_minmax(0,1fr)] @xl:gap-x-4"
  >
    <span
      className={cn(
        'text-right text-sm leading-6 font-semibold tabular-nums @xl:text-base @xl:leading-6',
        tone === 'now' && 'text-live-text',
        tone === 'overdue' && 'text-danger-text',
        (tone === 'far' || tone === 'closed') && 'font-medium text-green-700',
        (tone === 'done' || tone === 'open') && 'text-green-900',
      )}
    >
      {label}
    </span>
    <span aria-hidden className="relative">
      {!last && <span className="bg-rail absolute top-3 -bottom-3 left-[7px] w-0.5" />}
      <span className={cn('absolute top-1.5 left-0.5 h-3 w-3 rounded-full border-2', DOT[tone])} />
    </span>
    <div className="min-w-0 pb-6">{children}</div>
  </li>
);

const Line: React.FC<{ children: React.ReactNode; muted?: boolean }> = ({
  children,
  muted = false,
}) => (
  <p className={cn('text-base leading-6 font-medium', muted ? 'text-green-700' : 'text-green-900')}>
    {children}
  </p>
);

const Detail: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="text-sm text-green-700">{children}</p>
);

/** The forms of a step, each a row that opens it. */
const FormLinks: React.FC<{
  entries: readonly FormWithProgress[];
  /** How far off they are, where no line above them says it. */
  due?: string | undefined;
  onOpen: (formId: string) => void;
  locale: Locale;
}> = ({ entries, due, onOpen, locale }) => (
  // up by the first row's padding, so its name is on the line of its day
  <ul className="divide-line -mt-2.5 -mb-2.5 divide-y not-first:mt-1">
    {entries.map(({ form, progress }) => {
      const standing = standingOf(progress, locale);
      return (
        <li key={form.id}>
          <button
            type="button"
            data-opens={form.id}
            className="flex min-h-11 w-full cursor-pointer scroll-mt-56 items-center gap-3 py-2 text-left hover:text-green-700 focus-visible:outline-2 focus-visible:outline-green-600"
            onClick={() => onOpen(form.id)}
          >
            <span className="min-w-0 flex-1">
              <span className="block text-base leading-6 font-medium text-green-900">
                {form.title}
              </span>
              {standing !== undefined && (
                <span
                  className={cn(
                    'block text-sm',
                    progress.gap === 'revision' ? 'font-semibold text-amber-800' : 'text-green-700',
                  )}
                >
                  {standing}
                </span>
              )}
              {due !== undefined && <span className="block text-sm text-green-700">{due}</span>}
            </span>
            <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-green-400" />
          </button>
        </li>
      );
    })}
  </ul>
);

const toneOf = (day: TimelineDay): Tone => {
  if (day.daysLeft === 0) return 'now';
  if (day.due.length > 0) return day.daysLeft < 0 ? 'overdue' : 'open';
  if (day.handedIn.length > 0) return 'done';
  return day.closed.length > 0 ? 'closed' : 'far';
};

/**
 * The Hof's way to the camp as one line: what it handed in, today, what is due next with the
 * button that opens it, and what comes after.
 */
export const TimelineView: React.FC<{
  entries: readonly FormWithProgress[];
  deadlines: readonly HofDashboardDeadline[];
  /** A reviewer hands in nothing, so nothing is the next thing to do. */
  isReviewer: boolean;
  onOpen: (formId: string) => void;
  locale: Locale;
}> = ({ entries, deadlines, isReviewer, onOpen, locale }) => {
  const days = timelineOf(entries, deadlines, new Date());
  // a final version sent back is closed, and on no day either
  const withoutDeadline = entries.filter(
    ({ progress }) => progress.state !== 'done' && progress.deadline === undefined,
  );
  const nextDue = days.find((day) => day.due.length > 0);

  return (
    <div className="max-w-3xl space-y-2">
      <h2 className="sr-only">{translate('viewTimeline', locale)}</h2>
      <ol>
        {days.map((day, index) => {
          const dueIn =
            day.daysLeft === 0
              ? translate('dueToday', locale)
              : formatCountdown(day.daysLeft, locale);
          const single = day.due.length === 1 ? day.due[0] : undefined;
          return (
            <Step
              key={day.daysLeft}
              label={
                day.daysLeft === 0 ? translate('todayShort', locale) : formatDay(day.date, locale)
              }
              tone={toneOf(day)}
              last={index === days.length - 1}
            >
              {day.daysLeft === 0 && (
                <p className="text-base leading-6 text-green-700">
                  {formatDay(day.date, locale, 'long')}
                </p>
              )}
              {day.handedIn.length > 0 && (
                <FormLinks entries={day.handedIn} onOpen={onOpen} locale={locale} />
              )}
              {day.closed.length > 0 && (
                <FormLinks entries={day.closed} onOpen={onOpen} locale={locale} />
              )}
              {day.due.length > 0 && (
                <>
                  {day.due.length > 1 && (
                    <Line>
                      {translateCount(
                        day.due.length,
                        'submissionCountOne',
                        'submissionCountMany',
                        locale,
                      )}
                    </Line>
                  )}
                  {day.due.length > 1 && <Detail>{dueIn}</Detail>}
                  {single !== undefined && day === nextDue && !isReviewer ? (
                    <div className="space-y-2">
                      <div>
                        <Line>{single.form.title}</Line>
                        {single.progress.gap === 'revision' && (
                          <p className="text-sm font-semibold text-amber-800">
                            {standingOf(single.progress, locale)}
                          </p>
                        )}
                        <Detail>{dueIn}</Detail>
                      </div>
                      <button
                        type="button"
                        data-opens={single.form.id}
                        className={PRIMARY_BUTTON_CLASS}
                        onClick={() => onOpen(single.form.id)}
                      >
                        {translate(
                          single.progress.gap === 'revision' ? 'revise' : 'fillIn',
                          locale,
                        )}
                      </button>
                    </div>
                  ) : (
                    <FormLinks
                      entries={day.due}
                      due={single === undefined ? undefined : dueIn}
                      onOpen={onOpen}
                      locale={locale}
                    />
                  )}
                </>
              )}
              {day.milestones.map(({ id, title }) => (
                <Line key={id} muted>
                  {title}
                </Line>
              ))}
            </Step>
          );
        })}
      </ol>
      {withoutDeadline.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-base font-semibold text-green-900">
            {translate('noDeadline', locale)}
          </h3>
          <Card as="ul" divided>
            {withoutDeadline.map((entry) => (
              <FormRow
                key={entry.form.id}
                entry={entry}
                area={undefined}
                onOpen={() => onOpen(entry.form.id)}
                locale={locale}
              />
            ))}
          </Card>
        </section>
      )}
    </div>
  );
};
