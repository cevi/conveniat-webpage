import { FormMark, standingOf } from '@/features/hof-dashboard/components/dashboard-ui';
import type { HofDashboardAreaInfo } from '@/features/hof-dashboard/constants';
import type { FormWithProgress } from '@/features/hof-dashboard/utils/hof-timeline';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { ChevronRight } from 'lucide-react';
import type React from 'react';

/** One form as a row that opens it: its mark, its name, and where it stands or belongs. */
export const FormRow: React.FC<{
  entry: FormWithProgress;
  area: HofDashboardAreaInfo | undefined;
  /** Off in a group that says it for all of its rows. */
  showStanding?: boolean;
  /** Said instead of the area, such as the date a missing form is due. */
  detail?: string | undefined;
  onOpen: () => void;
  locale: Locale;
}> = ({ entry: { form, progress }, area, showStanding = true, detail, onOpen, locale }) => {
  const standing = detail ?? (showStanding ? standingOf(progress, locale) : undefined);
  return (
    <li>
      <button
        type="button"
        data-opens={form.id}
        className="flex min-h-12 w-full cursor-pointer scroll-mt-56 items-center gap-3 px-4 py-2 text-left transition hover:bg-gray-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-green-600"
        onClick={onOpen}
      >
        <FormMark progress={progress} />
        {/* under the name on a phone, where a word beside it would break it */}
        <span className="min-w-0 flex-1 @min-[480px]:flex @min-[480px]:items-center @min-[480px]:gap-4">
          <span className="block flex-1 text-base leading-snug font-medium text-green-900">
            {form.title}
          </span>
          <span
            className={cn(
              'block shrink-0 text-sm',
              progress.gap === 'revision' ? 'font-semibold text-amber-800' : 'text-green-700',
              // the area only where there is room for it beside the name
              standing === undefined && 'hidden @min-[480px]:block',
            )}
          >
            {standing ?? area?.label[locale]}
          </span>
        </span>
        <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-green-400" />
      </button>
    </li>
  );
};
