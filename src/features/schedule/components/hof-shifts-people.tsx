'use client';

import { Card } from '@/components/ui/card';
import { SectionLabel } from '@/components/ui/section-label';
import type { HofShiftDay } from '@/features/schedule/api/hof-shift-overview';
import { dayLabel, fill, hofShiftsTexts } from '@/features/schedule/components/hof-shifts-texts';
import { listHofPeople } from '@/features/schedule/utils/hof-shift-days';
import type { Locale } from '@/types/types';
import type React from 'react';

/** Whom of the Hof the AVP can still ask, then who does how many shifts and on which days. */
export const HofShiftsPeople: React.FC<{
  days: HofShiftDay[];
  leadersWithoutShift: { id: string; name: string }[];
  locale: Locale;
}> = ({ days, leadersWithoutShift, locale }) => {
  const people = listHofPeople(days);
  return (
    <>
      {leadersWithoutShift.length > 0 && (
        <section>
          <SectionLabel>
            {hofShiftsTexts.withoutShift[locale]} · {leadersWithoutShift.length}
          </SectionLabel>
          <Card as="ul" divided className="mt-2">
            {leadersWithoutShift.map((leader) => (
              <li
                key={leader.id}
                className="text-heading flex min-h-12 items-center px-3.5 py-2 text-[15px] font-semibold"
              >
                {leader.name}
              </li>
            ))}
          </Card>
          <p className="mt-2 text-[13px] text-green-700">
            {hofShiftsTexts.withoutShiftHint[locale]}
          </p>
        </section>
      )}
      <section>
        <SectionLabel>
          {hofShiftsTexts.enrolled[locale]} · {people.length}
        </SectionLabel>
        {people.length === 0 ? (
          <p className="mt-2 text-[15px] text-green-700">{hofShiftsTexts.noOne[locale]}</p>
        ) : (
          <Card as="ul" divided className="mt-2">
            {people.map((person) => (
              <li key={person.id} className="flex min-h-14 items-center gap-3 px-3.5 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="text-heading block text-[15px] font-semibold">
                    {person.name}
                  </span>
                  <span className="block text-[13.5px] text-green-700 tabular-nums">
                    {person.days.map((day) => dayLabel(locale, day)).join(', ')}
                  </span>
                </span>
                <span className="shrink-0 text-[14px] font-semibold text-green-800 tabular-nums">
                  {person.shifts === 1
                    ? hofShiftsTexts.oneShift[locale]
                    : fill(hofShiftsTexts.shiftCount[locale], { n: person.shifts })}
                </span>
              </li>
            ))}
          </Card>
        )}
      </section>
    </>
  );
};
