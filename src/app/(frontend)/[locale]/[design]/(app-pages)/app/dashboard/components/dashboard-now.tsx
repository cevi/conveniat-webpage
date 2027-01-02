'use client';
import {
  JetztSkeleton,
  LabelSkeleton,
} from '@/app/(frontend)/[locale]/[design]/(app-pages)/app/dashboard/components/dashboard-skeleton';
import type { ProgrammePhase } from '@/app/(frontend)/[locale]/[design]/(app-pages)/app/dashboard/utils/programme-phase';
import { programmePhaseOf } from '@/app/(frontend)/[locale]/[design]/(app-pages)/app/dashboard/utils/programme-phase';
import { selectJetzt } from '@/app/(frontend)/[locale]/[design]/(app-pages)/app/dashboard/utils/select-jetzt';
import { Card } from '@/components/ui/card';
import { ListRow } from '@/components/ui/list-row';
import { SectionLabel } from '@/components/ui/section-label';
import { useScheduleEntries } from '@/context/schedule-entries-context';
import { programmeLabels } from '@/features/schedule/constants/schedule-labels';
import type { CampScheduleEntryFrontendType } from '@/features/schedule/types/types';
import { getCategoryAccent } from '@/features/schedule/utils/category-utils';
import { resolveLocation } from '@/features/schedule/utils/location-utils';
import { slotOf } from '@/features/schedule/utils/programme-utils';
import { formatDuration, formatMinutesAsTime } from '@/features/schedule/utils/time-utils';
import { formatStoryDay } from '@/features/story/utils/story-time';
import { useNow } from '@/hooks/use-now';
import { useTRPC } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { Calendar, CalendarCheck, ChevronRight, MapPin } from 'lucide-react';
import Link from 'next/link';
import type React from 'react';
import { useMemo } from 'react';

import { useQuery } from '@tanstack/react-query';

const wholeProgramme: StaticTranslationString = {
  de: 'Ganzes Programm',
  en: 'Full programme',
  fr: 'Tout le programme',
};

const comingUp: StaticTranslationString = {
  de: 'Demnächst',
  en: 'Coming up',
  fr: 'Prochainement',
};

const startsOn: StaticTranslationString = {
  de: 'Das Programm beginnt am {{day}}.',
  en: 'The programme starts on {{day}}.',
  fr: 'Le programme commence le {{day}}.',
};

const daysToGo: StaticTranslationString = {
  de: 'Noch {{count}} Tage',
  en: '{{count}} days to go',
  fr: 'Encore {{count}} jours',
};

const startsTomorrow: StaticTranslationString = {
  de: 'Morgen geht es los.',
  en: 'It starts tomorrow.',
  fr: "C'est parti demain.",
};

const programmeOver: StaticTranslationString = {
  de: 'Das Programm ist zu Ende.',
  en: 'The programme is over.',
  fr: 'Le programme est terminé.',
};

const programmeMissing: StaticTranslationString = {
  de: 'Das Programm ist noch nicht da.',
  en: 'The programme is not here yet.',
  fr: "Le programme n'est pas encore là.",
};

const nothingMoreToday: StaticTranslationString = {
  de: 'Heute steht kein Programm mehr an.',
  en: 'There is no more programme today.',
  fr: "Plus de programme aujourd'hui.",
};

/** how many rows follow the card */
const LATER_COUNT = 2;

const hrefOf = (entry: CampScheduleEntryFrontendType): string => `/app/schedule?id=${entry.id}`;

/** The block on the card: category, title, place and end, and how long it still runs. */
const LeadCard: React.FC<{
  entry: CampScheduleEntryFrontendType;
  isRunning: boolean;
  minutes: number;
  locale: Locale;
}> = ({ entry, isRunning, minutes, locale }) => {
  const accent = getCategoryAccent(entry.category);
  // guarded, because a phone can restore a cached entry with a form it does not know
  const form = (programmeLabels.form as Record<string, Record<Locale, string> | undefined>)[
    entry.form ?? ''
  ]?.[locale];
  // a category named like the block, "Rollenspiel" over "Rollenspiel", says nothing twice
  const eyebrow = [accent.label, form].filter(
    (part) => part !== undefined && part !== '' && part !== entry.title,
  );
  const slot = slotOf(entry);
  const place = resolveLocation(entry.location)?.title;
  const facts = [
    place,
    slot === undefined
      ? undefined
      : programmeLabels.until[locale].replace('{{time}}', formatMinutesAsTime(slot.end)),
  ].filter((part) => part !== undefined && part !== '');

  return (
    <Link
      href={hrefOf(entry)}
      className="focus-visible:focus-surface border-line hover:bg-quiet block rounded-[14px] border bg-white px-4 py-3.5"
    >
      <span className="flex items-start justify-between gap-3">
        <span
          className={cn(
            'min-w-0 truncate pt-0.5 text-[13px] font-semibold',
            accent.label === '' ? 'text-green-700' : accent.text,
          )}
        >
          {eyebrow.join(' · ')}
        </span>
        <span
          className={cn(
            'inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums',
            isRunning ? 'bg-live-soft text-live-text' : 'bg-chip text-green-900',
          )}
        >
          {isRunning && <span className="bg-live h-1.5 w-1.5 rounded-full" aria-hidden="true" />}
          {programmeLabels[isRunning ? 'minutesLeft' : 'inMinutes'][locale].replace(
            '{{duration}}',
            formatDuration(minutes),
          )}
        </span>
      </span>
      <span className="font-heading text-heading mt-1 block text-[20px] leading-tight font-bold">
        {entry.title}
      </span>
      {facts.length > 0 && (
        <span className="mt-1.5 flex items-center gap-1 text-[13px] text-green-700 tabular-nums">
          {place !== undefined && place !== '' && (
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          <span className="truncate">{facts.join(' · ')}</span>
        </span>
      )}
    </Link>
  );
};

const noticeOf = (phase: ProgrammePhase, locale: Locale): { text: string; detail?: string } => {
  switch (phase.kind) {
    case 'missing': {
      return { text: programmeMissing[locale] };
    }
    case 'before': {
      return {
        text: startsOn[locale].replace('{{day}}', formatStoryDay(phase.firstDay, locale)),
        detail:
          phase.daysLeft === 1
            ? startsTomorrow[locale]
            : daysToGo[locale].replace('{{count}}', String(phase.daysLeft)),
      };
    }
    case 'during': {
      return { text: nothingMoreToday[locale] };
    }
    case 'after': {
      return { text: programmeOver[locale] };
    }
  }
};

/**
 * What stands in for the blocks when none is left today. Only good to know, so neutral, with its
 * sign like every notice. The hidden skeleton gives it the height of the loading state, so the
 * Schnellzugriff below stays where it is when the programme arrives.
 */
const JetztNotice: React.FC<{ phase: ProgrammePhase; locale: Locale }> = ({ phase, locale }) => {
  const { text, detail } = noticeOf(phase, locale);
  const Icon = phase.kind === 'before' || phase.kind === 'missing' ? Calendar : CalendarCheck;
  return (
    <div className="grid">
      <div className="invisible col-start-1 row-start-1">
        <JetztSkeleton />
      </div>
      <div className="bg-quiet col-start-1 row-start-1 flex flex-col items-center justify-center gap-3 rounded-[14px] px-4 py-3.5 text-center text-green-700">
        <Icon className="h-6 w-6 shrink-0" aria-hidden="true" />
        <div>
          <p className="text-[15px] text-balance">{text}</p>
          {detail !== undefined && <p className="mt-0.5 text-[13px] tabular-nums">{detail}</p>}
        </div>
      </div>
    </div>
  );
};

/** The heading of the section, with the way to the whole programme. */
const JetztHeader: React.FC<{ label: React.ReactNode; locale: Locale }> = ({ label, locale }) => (
  <div className="flex items-center justify-between gap-3">
    {label}
    <Link
      href="/app/schedule"
      // the target is 44px high, the focus marks only the words
      className="text-conveniat-green group -my-3 flex min-h-11 items-center text-[13px] font-semibold underline-offset-2 hover:underline focus-visible:outline-none"
    >
      <span className="group-focus-visible:focus-text">{wholeProgramme[locale]}</span>
    </Link>
  </div>
);

/** The section while the programme, or whether the CMS shows the section, is not known yet. */
const JetztLoading: React.FC<{ locale: Locale }> = ({ locale }) => (
  <>
    <JetztHeader label={<LabelSkeleton width="w-12" />} locale={locale} />
    <JetztSkeleton />
  </>
);

/**
 * What runs now and what comes next, or how far the programme is, computed against the camp's
 * clock. Rendered only once the programme is loaded, so prerendering never reads the clock.
 */
const JetztContent: React.FC<{
  entries: CampScheduleEntryFrontendType[];
  myQuartierIds: ReadonlySet<string>;
  locale: Locale;
}> = ({ entries, myQuartierIds, locale }) => {
  const now = useNow();
  const { lead, isRunning, minutes, later } = selectJetzt(entries, myQuartierIds, now, LATER_COUNT);
  const phase = programmePhaseOf(entries, now);
  const heading = phase.kind === 'before' ? comingUp : programmeLabels.now;

  return (
    <>
      <JetztHeader label={<SectionLabel>{heading[locale]}</SectionLabel>} locale={locale} />
      {lead === undefined ? (
        <JetztNotice phase={phase} locale={locale} />
      ) : (
        <div className="space-y-3">
          <LeadCard entry={lead} isRunning={isRunning} minutes={minutes} locale={locale} />
          {later.length > 0 && (
            <Card as="ul" divided>
              {later.map((entry) => {
                const slot = slotOf(entry);
                return (
                  <li key={entry.id}>
                    <ListRow href={hrefOf(entry)} className="min-h-[52px]">
                      <time className="w-12 shrink-0 text-[15px] font-bold text-green-900 tabular-nums">
                        {slot === undefined ? entry.timeslot.time : formatMinutesAsTime(slot.start)}
                      </time>
                      <span className="min-w-0 flex-1 truncate text-[15px] text-green-900">
                        {entry.title}
                      </span>
                      <ChevronRight
                        className="h-5 w-5 shrink-0 text-green-500"
                        aria-hidden="true"
                      />
                    </ListRow>
                  </li>
                );
              })}
            </Card>
          )}
        </div>
      )}
    </>
  );
};

/**
 * "Jetzt" on Home: the block running now for the user's Quartier, or the next one, and what
 * follows it today, with the way to the whole programme. Before the camp it says when the
 * programme begins, and after it that it is over.
 *
 * It reads the same entries as Programm, from the persisted query cache and, offline, from the
 * downloaded copy, so it renders at once and without a connection.
 */
export const DashboardNow: React.FC<{ locale: Locale }> = ({ locale }) => {
  const trpc = useTRPC();
  const { entries: localEntries } = useScheduleEntries();
  const { data: scheduleEntries } = useQuery(
    trpc.schedule.getScheduleEntries.queryOptions(undefined, {
      // a failed background revalidation must not throw away the cached entries, but without
      // any entries, cached or downloaded, there is nothing to show but the error
      throwOnError: (_error, query) => query.state.data === undefined && localEntries.length === 0,
    }),
  );
  const { data: myQuartiere } = useQuery(
    trpc.schedule.getMyQuartiere.queryOptions(undefined, {
      staleTime: 1000 * 60 * 5,
    }),
  );
  // the persisted query cache may hold anything an older version stored under these keys
  const myQuartierIds = useMemo(
    () =>
      new Set(
        (Array.isArray(myQuartiere) ? myQuartiere : [])
          .map((quartier) => quartier.id)
          .filter((id): id is string => typeof id === 'string'),
      ),
    [myQuartiere],
  );
  const entries =
    Array.isArray(scheduleEntries) && scheduleEntries.length > 0 ? scheduleEntries : localEntries;

  return (
    <section className="space-y-2">
      {scheduleEntries === undefined && localEntries.length === 0 ? (
        <JetztLoading locale={locale} />
      ) : (
        <JetztContent entries={entries} myQuartierIds={myQuartierIds} locale={locale} />
      )}
    </section>
  );
};

/**
 * "Jetzt" as the CMS configures it: the switch "«Jetzt» anzeigen" of the App Landing Page takes
 * the section off Home. Until the switch is known it only loads, so a section that is switched
 * off never shows its blocks for a moment. A failure without a cached configuration is thrown by
 * `DashboardLandingSection`, which reads the same query.
 */
export const DashboardNowSection: React.FC<{ locale: Locale }> = ({ locale }) => {
  const trpc = useTRPC();
  const { data: dashboardConfig } = useQuery(
    trpc.appContent.getDashboardConfig.queryOptions({ locale }, { staleTime: 60 * 1000 }),
  );

  if (dashboardConfig === undefined) {
    return (
      <section className="space-y-2">
        <JetztLoading locale={locale} />
      </section>
    );
  }
  // read defensively: a configuration cached before the switch existed has none
  const { showNow } = dashboardConfig as { showNow?: boolean };
  return showNow === false ? <></> : <DashboardNow locale={locale} />;
};
