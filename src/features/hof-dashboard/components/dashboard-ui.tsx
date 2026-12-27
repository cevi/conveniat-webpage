import {
  HOF_ENTRY_STATUS_LABELS,
  type HofAreaIcon,
  type HofEntryStatus,
} from '@/features/hof-dashboard/constants';
import { formatCountdown, formatDay, translate } from '@/features/hof-dashboard/texts';
import {
  isOpen,
  type SubmissionProgress,
} from '@/features/hof-dashboard/utils/submission-progress';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import {
  CalendarDays,
  ClipboardList,
  Hammer,
  Info,
  Lock,
  Package,
  Sparkles,
  Tent,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type React from 'react';

/** The main action, the submit button of the site's forms. */
export const PRIMARY_BUTTON_CLASS =
  'bg-conveniat-green inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-bold text-gray-100 transition duration-100 hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50 sm:text-base [&_svg]:h-4 [&_svg]:w-4';

/** A secondary action: outlined, on white. */
export const SECONDARY_BUTTON_CLASS =
  'border-line inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border bg-white px-4 py-2 text-sm font-semibold text-green-900 transition duration-100 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 sm:text-base [&_svg]:h-4 [&_svg]:w-4';

/** A quiet action without a frame, such as "Ansehen" next to what is done. */
export const QUIET_BUTTON_CLASS =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-green-900 transition hover:bg-gray-50 [&_svg]:h-4 [&_svg]:w-4';

/** The quiet label over a column or a part of a table. */
export const LABEL_CLASS = 'text-sm font-semibold text-green-700';

/** The card every part of the dashboard sits in, so their edges and padding match. */
export const Panel: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className,
}) => (
  <section className={cn('border-line rounded-[14px] border bg-white p-5 @xl:p-6', className)}>
    {children}
  </section>
);

/** The heading of a panel. */
export const SectionHeading: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className }) => (
  <h3
    className={cn(
      'font-heading text-conveniat-green text-base font-extrabold text-balance',
      className,
    )}
  >
    {children}
  </h3>
);

/** Where something handed in stands, as a mark: accepted, waiting, sent back, or missing. */
export type MarkState = 'accepted' | 'waiting' | 'revision' | 'missing';

const MARK_TONE: Record<MarkState, string> = {
  accepted: 'text-conveniat-green',
  waiting: 'text-conveniat-green',
  revision: 'text-amber-700',
  missing: 'text-green-300',
};

/** What a submission's status looks like as a mark. */
const MARK_OF_STATUS: Record<HofEntryStatus, MarkState> = {
  submitted: 'waiting',
  inReview: 'waiting',
  revisionRequired: 'revision',
  accepted: 'accepted',
};

/** Full once accepted, half while it waits for the Ressort, a dot once sent back, else empty. */
export const StateMark: React.FC<{ state: MarkState; className?: string }> = ({
  state,
  className,
}) => (
  <svg
    viewBox="0 0 16 16"
    aria-hidden
    className={cn('h-[16px] w-[16px] shrink-0', MARK_TONE[state], className)}
  >
    <circle
      cx="8"
      cy="8"
      r="6.5"
      fill={state === 'accepted' ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={state === 'missing' ? 1.25 : 1.75}
    />
    {state === 'waiting' && <path d="M8 1.5a6.5 6.5 0 0 0 0 13z" fill="currentColor" />}
    {state === 'revision' && <circle cx="8" cy="8" r="2.75" fill="currentColor" />}
  </svg>
);

/** Where a form stands, as one mark; one that closed or is overdue says so. */
export const FormMark: React.FC<{ progress: SubmissionProgress }> = ({ progress }) => {
  if (progress.state === 'closed') {
    return <Lock aria-hidden className="h-[16px] w-[16px] shrink-0 text-green-500" />;
  }
  if (progress.gap === 'revision') return <StateMark state="revision" />;
  if (progress.state === 'overdue') return <StateMark state="missing" className="text-danger" />;
  if (progress.gap === 'missing') return <StateMark state="missing" />;
  return <StateMark state={progress.status === 'accepted' ? 'accepted' : 'waiting'} />;
};

/** Where a form stands in a word, where that is more than open. */
export const standingOf = (progress: SubmissionProgress, locale: Locale): string | undefined => {
  if (progress.state === 'closed') return translate('gapClosed', locale);
  if (progress.gap === 'revision') return HOF_ENTRY_STATUS_LABELS.revisionRequired[locale];
  if (progress.gap === 'missing') return undefined;
  return HOF_ENTRY_STATUS_LABELS[progress.status ?? 'submitted'][locale];
};

/** Where one submission stands, with the mark and the word of the lists. */
export const EntryStanding: React.FC<{ status: HofEntryStatus; locale: Locale }> = ({
  status,
  locale,
}) => (
  <span
    className={cn(
      'inline-flex items-center gap-2 text-sm',
      status === 'revisionRequired' ? 'font-semibold text-amber-800' : 'text-green-700',
    )}
  >
    <StateMark state={MARK_OF_STATUS[status]} />
    {HOF_ENTRY_STATUS_LABELS[status][locale]}
  </span>
);

/**
 * Where a form stands, with the same mark and words as in the lists, and while something is
 * missing the due date and how far off it is.
 */
export const ProgressLine: React.FC<{ progress: SubmissionProgress; locale: Locale }> = ({
  progress,
  locale,
}) => {
  const due: string[] = [];
  if (isOpen(progress) && progress.deadline !== undefined) {
    due.push(translate('dueOn', locale, { date: formatDay(progress.deadline, locale, 'long') }));
  }
  if (isOpen(progress) && progress.daysLeft !== undefined) {
    due.push(formatCountdown(progress.daysLeft, locale));
  }
  const standing = standingOf(progress, locale);
  return (
    // a span, since it also sits inside the overview's row buttons
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-base">
      <FormMark progress={progress} />
      <span
        className={cn(
          'font-semibold',
          progress.gap === 'revision' ? 'text-amber-800' : 'text-green-900',
        )}
      >
        {standing ?? translate('gapMissing', locale)}
      </span>
      {due.length > 0 && (
        <span className={progress.state === 'overdue' ? 'text-danger-text' : 'text-green-700'}>
          {due.join(' · ')}
        </span>
      )}
    </span>
  );
};

/** The icons an editor can give a tab, by the name the dashboard settings store. */
const AREA_ICON: Record<HofAreaIcon, LucideIcon> = {
  hammer: Hammer,
  sparkles: Sparkles,
  package: Package,
  'clipboard-list': ClipboardList,
  info: Info,
  users: Users,
  tent: Tent,
  calendar: CalendarDays,
};

/**
 * The area's icon, in front of its name wherever an area is named. The icon tells the areas
 * apart, not a colour: every area is in the secondary text colour, as the app's icons are.
 */
export const AreaIcon: React.FC<{ icon: HofAreaIcon; className?: string }> = ({
  icon,
  className,
}) => {
  const Icon = AREA_ICON[icon];
  return <Icon aria-hidden className={cn('h-4 w-4 shrink-0 text-green-700', className)} />;
};
