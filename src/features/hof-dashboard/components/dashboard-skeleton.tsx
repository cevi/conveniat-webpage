import { Card } from '@/components/ui/card';
import { segmentedTrackClassName } from '@/components/ui/segmented-control';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDate, translate } from '@/features/hof-dashboard/texts';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

/**
 * The placeholders take the frames of what replaces them: the same cards, gaps and container
 * queries as the list of a Hof's forms (form-list-view.tsx), the screen most people land on. Only
 * the words inside pulse, so nothing moves when the data arrives.
 */

/** The line under the page's title that names the Hof's AVP. */
export const ResponsibleLineSkeleton: React.FC = () => (
  <div className="flex h-6 items-center">
    <Skeleton className="h-4 w-72 max-w-full" />
  </div>
);

/**
 * Words as a placeholder: the real text in the real type, invisible on the pulsing grey, so it
 * takes the height and wraps into the lines the loaded text will, at every width and with the
 * larger type on a desktop.
 */
const Words: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className,
}) => (
  <span
    className={cn(
      'bg-quiet animate-pulse rounded-md box-decoration-clone text-transparent',
      className,
    )}
  >
    {children}
  </span>
);

const RowSkeleton: React.FC = () => (
  <li className="flex min-h-12 items-center gap-3 px-4">
    <Skeleton className="h-[18px] w-[18px] shrink-0 rounded-full" />
    <Skeleton className="h-4 w-1/2" />
  </li>
);

/** One group of the list: until when, and its forms. */
const GroupSkeleton: React.FC<{ rows: number; locale: Locale }> = ({ rows, locale }) => (
  <div className="space-y-2">
    <p className="text-base font-semibold">
      <Words>{formatDate('2027-01-31', locale)}</Words>
    </p>
    <Card as="ul" divided className="overflow-clip">
      {Array.from({ length: rows }, (_, index) => (
        <RowSkeleton key={index} />
      ))}
    </Card>
  </div>
);

/** The choice of views and the list of forms, while the Hof's data loads. */
export const HofSkeleton: React.FC<{ locale: Locale }> = ({ locale }) => (
  <div className="space-y-6" role="status">
    <div className={cn(segmentedTrackClassName, 'w-fit max-w-full animate-pulse overflow-hidden')}>
      {(['viewList', 'viewTimeline', 'tabDocuments'] as const).map((key) => (
        <span
          key={key}
          className="flex shrink-0 items-center px-4 text-sm font-semibold text-transparent"
        >
          {translate(key, locale)}
        </span>
      ))}
    </div>
    <div className="max-w-3xl space-y-6">
      <p className="font-heading text-2xl font-extrabold">
        <Words>{translate('openCountMany', locale, { n: 9 })}</Words>
      </p>
      <GroupSkeleton rows={1} locale={locale} />
      <GroupSkeleton rows={5} locale={locale} />
    </div>
    {/* last, where the gap above it does not count: it takes no room */}
    <span className="sr-only">{translate('loading', locale)}</span>
  </div>
);

/**
 * The whole dashboard before anything is known, which is also what the prerendered page holds.
 * `data-page-bar-pending` holds the place of the bar the dashboard sets above the page's title
 * (page-bar.tsx), so that bar does not push everything down when it arrives.
 */
export const DashboardSkeleton: React.FC<{ locale: Locale }> = ({ locale }) => (
  <div className="space-y-6" data-page-bar-pending>
    <ResponsibleLineSkeleton />
    <HofSkeleton locale={locale} />
  </div>
);

/** A list over every Hof while it loads. */
export const ListSkeleton: React.FC<{ locale: Locale }> = ({ locale }) => (
  <div role="status">
    <Card as="ul" divided className="overflow-clip">
      {Array.from({ length: 8 }, (_, index) => (
        <RowSkeleton key={index} />
      ))}
    </Card>
    <span className="sr-only">{translate('loading', locale)}</span>
  </div>
);
