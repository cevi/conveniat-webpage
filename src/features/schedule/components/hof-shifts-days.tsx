'use client';

import { Card } from '@/components/ui/card';
import { SectionLabel } from '@/components/ui/section-label';
import type {
  HofShiftDay,
  HofShiftPerson,
  OpenShift,
} from '@/features/schedule/api/hof-shift-overview';
import { HofReminderButton } from '@/features/schedule/components/hof-shifts-reminder';
import { dayLabel, fill, hofShiftsTexts } from '@/features/schedule/components/hof-shifts-texts';
import { openSlotsOf } from '@/features/schedule/utils/hof-shift-days';
import { isShiftOver } from '@/features/schedule/utils/unenrollment-deadline';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { Check, ChevronDown, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import type React from 'react';
import { useState } from 'react';

const timeRange = (time: string): string => time.replace(' - ', '–');

/** Whether the person came, once the Schichtleitung marked it; nothing before. */
const Attendance: React.FC<{ attendance: HofShiftPerson['attendance']; locale: Locale }> = ({
  attendance,
  locale,
}) => {
  if (attendance === 'PRESENT') {
    return (
      <span className="text-conveniat-green flex shrink-0 items-center gap-1 text-[13px] font-semibold">
        <Check className="h-4 w-4" aria-hidden="true" />
        {hofShiftsTexts.present[locale]}
      </span>
    );
  }
  if (attendance === 'ABSENT') {
    return (
      <span className="text-danger-text shrink-0 text-[13px] font-semibold">
        {hofShiftsTexts.absent[locale]}
      </span>
    );
  }
  return <></>;
};

const OpenShiftRow: React.FC<{ shift: OpenShift; locale: Locale }> = ({ shift, locale }) => {
  const pathname = usePathname();
  const parameters = new URLSearchParams(useSearchParams().toString());
  parameters.set('id', shift.id);
  let places: string | undefined;
  if (shift.placesLeft === 1) places = hofShiftsTexts.onePlaceLeft[locale];
  else if (shift.placesLeft !== undefined)
    places = fill(hofShiftsTexts.placesLeft[locale], { n: shift.placesLeft });

  return (
    <li>
      <Link
        href={`${pathname}?${parameters.toString()}`}
        className="focus-visible:focus-row flex min-h-14 items-center gap-3 px-3.5 py-2.5"
      >
        <span className="min-w-0 flex-1">
          <span className="text-heading block text-[15px] font-semibold">{shift.title}</span>
          <span className="block text-[13.5px] text-green-700 tabular-nums">
            {[timeRange(shift.time), places].filter(Boolean).join(' · ')}
          </span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-green-700" aria-hidden="true" />
      </Link>
    </li>
  );
};

/** Who of the Hof comes on a day, and while it is short, where there is a place left. */
export const HofDayDetails: React.FC<{
  day: HofShiftDay;
  hofName: string;
  isPast?: boolean;
  /** leaves out the heading over the people, where the section is already named */
  withoutHeading?: boolean;
  locale: Locale;
}> = ({ day, hofName, isPast = false, withoutHeading = false, locale }) => {
  const isShort = !isPast && openSlotsOf(day) > 0;
  // absent in the persisted cache of an older build
  const openShifts = ((day.openShifts as OpenShift[] | undefined) ?? []).filter(
    (shift) => !isShiftOver({ date: `${day.day}T12:00:00Z`, time: shift.time }),
  );

  return (
    <div className="flex flex-col gap-3.5">
      <div>
        {!withoutHeading && day.people.length > 0 && (
          <SectionLabel as="h3" className="mb-2">
            {hofShiftsTexts.enrolled[locale]}
          </SectionLabel>
        )}
        {day.people.length === 0 ? (
          <p className="text-[15px] text-green-700">{hofShiftsTexts.noOne[locale]}</p>
        ) : (
          <Card as="ul" divided>
            {day.people.map((person) => (
              <li
                key={`${person.shiftId} ${person.personId}`}
                className="flex items-center gap-3 px-3.5 py-2.5"
              >
                <span className="min-w-0 flex-1">
                  <span className="text-heading block text-[15px] font-semibold">
                    {person.name}
                  </span>
                  <span className="block text-[13.5px] text-green-700 tabular-nums">
                    {timeRange(person.time)} · {person.shiftTitle}
                  </span>
                </span>
                <Attendance attendance={person.attendance} locale={locale} />
              </li>
            ))}
          </Card>
        )}
      </div>
      {isShort && openShifts.length > 0 && (
        <div>
          <SectionLabel as="h3" className="mb-2">
            {hofShiftsTexts.placesHere[locale]}
          </SectionLabel>
          <Card as="ul" divided>
            {openShifts.map((shift) => (
              <OpenShiftRow key={shift.id} shift={shift} locale={locale} />
            ))}
          </Card>
        </div>
      )}
      {isShort && (
        <HofReminderButton
          hofName={hofName}
          days={[day]}
          label={hofShiftsTexts.remindDay[locale]}
          variant="outlined"
          locale={locale}
        />
      )}
    </div>
  );
};

/** A stroke per Einsatz of the day, filled once somebody took it. */
const SlotStrokes: React.FC<{ done: number; quota: number }> = ({ done, quota }) => (
  <span className={cn('flex h-1.5 w-full', quota > 8 ? 'gap-0.5' : 'gap-[3px]')} aria-hidden="true">
    {Array.from({ length: quota }, (_, index) => (
      <span
        key={index}
        className={cn(
          'h-full min-w-0 flex-1 rounded-full',
          index < done ? 'bg-conveniat-green' : 'bg-chip',
        )}
      />
    ))}
  </span>
);

/** Where the day stands, in a word: what is open, that it is reached, or who came. */
const DayState: React.FC<{ day: HofShiftDay; isPast: boolean; locale: Locale }> = ({
  day,
  isPast,
  locale,
}) => {
  if (day.quota === undefined) {
    return (
      <span className="text-green-700">
        {fill(hofShiftsTexts.enrolledOnly[locale], { done: day.enrolled })}
      </span>
    );
  }
  if (isPast) {
    return (
      <span className="text-green-700">
        {fill(hofShiftsTexts.ofQuota[locale], { done: day.enrolled, quota: day.quota })}
      </span>
    );
  }
  const open = openSlotsOf(day);
  if (open > 0) {
    return (
      <span className="text-heading font-bold">
        {fill(hofShiftsTexts.open[locale], { n: open })}
      </span>
    );
  }
  const surplus = day.enrolled - day.quota;
  return (
    <span className="text-conveniat-green flex items-center gap-1 font-semibold">
      <Check className="h-4 w-4" aria-hidden="true" />
      {surplus > 0
        ? fill(hofShiftsTexts.surplus[locale], { n: surplus })
        : hofShiftsTexts.reached[locale]}
    </span>
  );
};

const DayRow: React.FC<{ day: HofShiftDay; hofName: string; isPast: boolean; locale: Locale }> = ({
  day,
  hofName,
  isPast,
  locale,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <li>
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
        className="focus-visible:focus-row flex min-h-14 w-full cursor-pointer items-center gap-3 px-3.5 py-3 text-left"
      >
        <span
          className={cn(
            'font-heading w-[86px] shrink-0 text-[15px] font-bold whitespace-nowrap tabular-nums',
            isPast ? 'text-green-700' : 'text-heading',
          )}
        >
          {dayLabel(locale, day.day)}
        </span>
        <span className="min-w-0 flex-1">
          {day.quota !== undefined && <SlotStrokes done={day.enrolled} quota={day.quota} />}
        </span>
        <span className="flex min-w-[78px] shrink-0 justify-end text-[14px] whitespace-nowrap tabular-nums">
          <DayState day={day} isPast={isPast} locale={locale} />
        </span>
        <ChevronDown
          className={cn(
            'h-5 w-5 shrink-0 text-green-700 transition-transform',
            isOpen && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>
      {isOpen && (
        <div className="bg-page border-line border-t px-3.5 pt-3.5 pb-4">
          <HofDayDetails day={day} hofName={hofName} isPast={isPast} locale={locale} />
        </div>
      )}
    </li>
  );
};

/** The days of a Hof as rows that open. */
export const HofDayList: React.FC<{
  days: HofShiftDay[];
  hofName: string;
  isPast?: boolean;
  locale: Locale;
}> = ({ days, hofName, isPast = false, locale }) => (
  <Card as="ul" divided>
    {days.map((day) => (
      <DayRow key={day.day} day={day} hofName={hofName} isPast={isPast} locale={locale} />
    ))}
  </Card>
);
