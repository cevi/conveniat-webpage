import { SectionLabel } from '@/components/ui/section-label';
import { dailyText, openingHoursText, weekdayText } from '@/features/map/utils/opening-hours-texts';
import type { CampMapAnnotation as CampMapAnnotationPayloadDocumentType } from '@/features/payload-cms/payload-types';
import type { Locale } from '@/types/types';
import type React from 'react';

interface AnnotationOpeningHoursSectionProperties {
  openingHours: CampMapAnnotationPayloadDocumentType['openingHours'];
  locale: Locale;
}

/** When a place is open, one row per day with its hours, like the programme at the place. */
export const AnnotationOpeningHoursSection: React.FC<AnnotationOpeningHoursSectionProperties> = ({
  openingHours,
  locale,
}) => {
  if (!openingHours || openingHours.length === 0) return <></>;
  return (
    <section className="pt-3 pb-4">
      <SectionLabel as="h3">{openingHoursText[locale]}</SectionLabel>
      <ul className="mt-1">
        {openingHours.map((entry, index) => (
          <li
            key={entry.id ?? index}
            className="border-line flex min-h-11 items-center justify-between gap-3 border-b py-2 text-[15px] last:border-b-0"
          >
            <span className="text-green-700">
              {entry.day ? weekdayText[entry.day][locale] : dailyText[locale]}
            </span>
            <span className="font-semibold text-green-900 tabular-nums">{entry.time}</span>
          </li>
        ))}
      </ul>
    </section>
  );
};
