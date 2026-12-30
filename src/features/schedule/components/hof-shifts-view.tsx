'use client';

import { EmptyState } from '@/components/ui/empty-state';
import { SectionLabel } from '@/components/ui/section-label';
import { segmentClassName, segmentedTrackClassName } from '@/components/ui/segmented-control';
import type { HofShiftDay, HofShiftOverview } from '@/features/schedule/api/hof-shift-overview';
import { HofDayDetails, HofDayList } from '@/features/schedule/components/hof-shifts-days';
import { HofShiftsPeople } from '@/features/schedule/components/hof-shifts-people';
import { HofShiftsSummary } from '@/features/schedule/components/hof-shifts-summary';
import { dayParts, fill, hofShiftsTexts } from '@/features/schedule/components/hof-shifts-texts';
import { ShiftsComponent } from '@/features/schedule/components/shifts-component';
import { openSlotsOf, splitHofDays } from '@/features/schedule/utils/hof-shift-days';
import { useTRPC } from '@/trpc/client';
import type { Locale } from '@/types/types';
import { campClockOf } from '@/utils/camp-clock';
import { cn } from '@/utils/tailwindcss-override';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Users } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';

const Segments: React.FC<{
  options: { id: string; label: string }[];
  chosen: string;
  onChoose: (id: string) => void;
}> = ({ options, chosen, onChoose }) => (
  <div className={segmentedTrackClassName} role="group">
    {options.map(({ id, label }) => (
      <button
        key={id}
        type="button"
        aria-pressed={id === chosen}
        className={cn(segmentClassName(id === chosen), 'flex-1 text-[15px] font-semibold')}
        onClick={() => onChoose(id)}
      >
        <span className="truncate px-2">{label}</span>
      </button>
    ))}
  </div>
);

/** The days gone by, folded away: during the camp the AVP looks at today and what comes. */
const PastDays: React.FC<{ days: HofShiftDay[]; hofName: string; locale: Locale }> = ({
  days,
  hofName,
  locale,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <section>
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
        className="focus-visible:focus-surface flex min-h-11 w-full cursor-pointer items-center justify-between rounded-xl text-left"
      >
        <SectionLabel>
          {hofShiftsTexts.pastDays[locale]} · {days.length}
        </SectionLabel>
        <ChevronDown
          className={cn(
            'mr-3.5 h-5 w-5 text-green-700 transition-transform',
            isOpen && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>
      {isOpen && <HofDayList days={days} hofName={hofName} isPast locale={locale} />}
    </section>
  );
};

/** Today first, then the days to come, then those gone by. */
const HofShiftsByDay: React.FC<{ days: HofShiftDay[]; hofName: string; locale: Locale }> = ({
  days,
  hofName,
  locale,
}) => {
  const { past, today, next } = splitHofDays(days, campClockOf(new Date()).dayKey);
  const todayParts = today && dayParts(locale, today.day, 'long');
  const openToday = today === undefined ? 0 : openSlotsOf(today);
  return (
    <>
      {today !== undefined && todayParts !== undefined && (
        <section>
          <SectionLabel className="mb-2">
            {fill(hofShiftsTexts.today[locale], {
              day: `${todayParts.weekday} ${todayParts.date}`,
            })}
            {openToday > 0 && ` · ${fill(hofShiftsTexts.open[locale], { n: openToday })}`}
          </SectionLabel>
          <HofDayDetails day={today} hofName={hofName} withoutHeading locale={locale} />
        </section>
      )}
      {next.length > 0 && (
        <section>
          {(today !== undefined || past.length > 0) && (
            <SectionLabel className="mb-2">{hofShiftsTexts.nextDays[locale]}</SectionLabel>
          )}
          <HofDayList days={next} hofName={hofName} locale={locale} />
        </section>
      )}
      {past.length > 0 && <PastDays days={past} hofName={hofName} locale={locale} />}
    </>
  );
};

/**
 * "Mein Hof" on the Schichteinsätze: for the AVP, who makes sure the Hof takes on what the
 * Helferpool asks of it. What is still open per day, who comes and where there are places left,
 * and by person who does how much and whom to ask. The AVP asks people and does not enrol them.
 */
export const HofShiftsView: React.FC<{ locale: Locale }> = ({ locale }) => {
  const trpc = useTRPC();
  const [hofId, setHofId] = useState<string | undefined>();
  const [grouping, setGrouping] = useState('day');
  const { data } = useQuery(
    trpc.shifts.getHofShiftOverview.queryOptions(hofId === undefined ? undefined : { hofId }),
  );

  // read defensively: a persisted cache from an older build may hold another shape
  const overview: HofShiftOverview | undefined = data;
  const hoefe = Array.isArray(overview?.hoefe) ? overview.hoefe : [];
  const days = Array.isArray(overview?.days) ? overview.days : [];
  const hof = hoefe.find((entry) => entry.id === overview?.hofId);
  // a link to "Mein Hof" opened by someone who is AVP of no Hof shows the shifts instead
  if (hof === undefined) return data === undefined ? <></> : <ShiftsComponent locale={locale} />;

  const today = campClockOf(new Date()).dayKey;
  const daysAhead = days.filter((day) => (day.quota ?? 0) > 0 && day.day >= today);

  return (
    <article className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4 sm:p-6">
      {hoefe.length > 1 && (
        <Segments
          options={hoefe.map(({ id, name }) => ({ id, label: name }))}
          chosen={hof.id}
          onChoose={setHofId}
        />
      )}

      {days.length === 0 ? (
        <EmptyState
          icon={Users}
          title={hofShiftsTexts.emptyTitle[locale]}
          description={hofShiftsTexts.emptyHint[locale]}
        />
      ) : (
        <>
          {daysAhead.length > 0 && (
            <HofShiftsSummary hofName={hof.name} days={daysAhead} locale={locale} />
          )}
          <Segments
            options={[
              { id: 'day', label: hofShiftsTexts.byDay[locale] },
              { id: 'person', label: hofShiftsTexts.byPerson[locale] },
            ]}
            chosen={grouping}
            onChoose={setGrouping}
          />
          {grouping === 'person' ? (
            <HofShiftsPeople
              days={days}
              leadersWithoutShift={overview?.leadersWithoutShift ?? []}
              locale={locale}
            />
          ) : (
            <HofShiftsByDay days={days} hofName={hof.name} locale={locale} />
          )}
        </>
      )}
    </article>
  );
};
