'use client';

import type { HofShiftDay } from '@/features/schedule/api/hof-shift-overview';
import { HofReminderButton } from '@/features/schedule/components/hof-shifts-reminder';
import {
  dayLabel,
  dayParts,
  fill,
  hofShiftsTexts,
} from '@/features/schedule/components/hof-shifts-texts';
import { openSlotsOf } from '@/features/schedule/utils/hof-shift-days';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { Check } from 'lucide-react';
import type React from 'react';

/** The height of the tallest column; a Hof with few Einsätze a day stays lower. */
const CHART_HEIGHT = 132;
const LARGEST_STEP = 17;

/**
 * A column per day and a block per Einsatz, filled once somebody took it. The blocks shrink with
 * the largest quota, so a large Hof with a dozen a day fits as well as one with three.
 */
const DayColumns: React.FC<{ days: HofShiftDay[]; locale: Locale }> = ({ days, locale }) => {
  const largest = Math.max(1, ...days.map((day) => day.quota ?? 0));
  const step = Math.min(LARGEST_STEP, CHART_HEIGHT / largest);
  const gap = step >= 8 ? 3 : 1;
  const label = days
    .map(
      (day) =>
        `${dayLabel(locale, day.day)} ${fill(hofShiftsTexts.ofQuota[locale], {
          done: day.enrolled,
          quota: day.quota ?? 0,
        })}`,
    )
    .join(', ');

  return (
    <div role="img" aria-label={label} className="flex items-end gap-1">
      {days.map((day) => {
        const { weekday, date } = dayParts(locale, day.day);
        const open = openSlotsOf(day);
        return (
          <div key={day.day} className="flex min-w-0 flex-1 flex-col items-center">
            <span className="text-heading flex h-5 items-center text-[13px] font-bold tabular-nums">
              {open > 0 ? open : <Check className="text-conveniat-green h-3.5 w-3.5" />}
            </span>
            <span className="flex w-full flex-col-reverse" style={{ gap }}>
              {Array.from({ length: day.quota ?? 0 }, (_, index) => (
                <span
                  key={index}
                  className={cn(
                    'w-full rounded-[3px]',
                    index < day.enrolled
                      ? 'bg-conveniat-green'
                      : 'border-rail-node border border-dashed',
                  )}
                  style={{ height: step - gap }}
                />
              ))}
            </span>
            <span className="mt-1.5 text-[11px] leading-[14px] font-semibold text-green-700">
              {weekday}
            </span>
            <span className="text-[11px] leading-[14px] text-green-700 tabular-nums">
              {Number.parseInt(date, 10)}.
            </span>
          </div>
        );
      })}
    </div>
  );
};

/** What the Hof still owes from today on, day by day, and the button that asks its people. */
export const HofShiftsSummary: React.FC<{
  hofName: string;
  /** the days from today on that have a quota */
  days: HofShiftDay[];
  locale: Locale;
}> = ({ hofName, days, locale }) => {
  const open = days.reduce((sum, day) => sum + openSlotsOf(day), 0);
  let title = fill(hofShiftsTexts.openTitle[locale], { n: open });
  if (open === 0) title = hofShiftsTexts.allFilled[locale];
  else if (open === 1) title = hofShiftsTexts.openTitleOne[locale];

  return (
    <section className="border-line flex flex-col gap-4 rounded-[14px] border bg-white p-4">
      <div>
        <p className="text-[13px] font-semibold text-green-700">{hofName}</p>
        <h2 className="font-heading text-heading mt-0.5 text-[22px] leading-7 font-extrabold tabular-nums">
          {title}
        </h2>
      </div>
      <DayColumns days={days} locale={locale} />
      <p className="text-[13px] leading-[18px] text-green-700">{hofShiftsTexts.duty[locale]}</p>
      {open > 0 && (
        <HofReminderButton
          hofName={hofName}
          days={days}
          label={hofShiftsTexts.remind[locale]}
          variant="primary"
          locale={locale}
        />
      )}
    </section>
  );
};
