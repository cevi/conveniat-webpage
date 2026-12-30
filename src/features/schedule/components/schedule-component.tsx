'use client';
import { SetHeaderActions } from '@/components/header/header-actions';
import { SetOfflineNote } from '@/components/offline-banner';
import { QueryUnavailable } from '@/components/ui/query-unavailable';
import { useScheduleEntries } from '@/context/schedule-entries-context';
import { DateCarouselViewWrapper } from '@/features/schedule/components/date-carousel-view-wrapper';
import { NoProgramPlaceholder } from '@/features/schedule/components/no-program-placeholder';
import { ProvisionalNote } from '@/features/schedule/components/provisional-mark';
import { ScheduleList } from '@/features/schedule/components/schedule-list';
import { ScheduleLoadingSkeleton } from '@/features/schedule/components/schedule-loading-skeleton';
import {
  ScheduleViewSummary,
  ScheduleViewToggles,
} from '@/features/schedule/components/schedule-view-toggles';
import {
  FilterHeaderButton,
  SearchFilterBar,
  SearchHeaderButton,
} from '@/features/schedule/components/search-filter-bar';
import { programmeLabels } from '@/features/schedule/constants/schedule-labels';
import { ScheduleStatusProvider } from '@/features/schedule/context/schedule-status-context';
import { useSavedLeaderNotes } from '@/features/schedule/hooks/use-leader-notes';
import { useProgrammeAgeText } from '@/features/schedule/hooks/use-programme-age-text';
import { useSchedule } from '@/features/schedule/hooks/use-schedule';
import { useScheduleFilters } from '@/features/schedule/hooks/use-schedule-filter';
import { useScheduleScope } from '@/features/schedule/hooks/use-schedule-scope';
import {
  byStart,
  findNowAndNext,
  isForQuartiere,
  kindOf,
} from '@/features/schedule/utils/programme-utils';
import { provisionalOf } from '@/features/schedule/utils/provisional';
import { dayKeyOf } from '@/features/schedule/utils/time-utils';
import { buildTimeline } from '@/features/schedule/utils/timeline';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { useNow } from '@/hooks/use-now';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { useStar } from '@/hooks/use-star';
import { useTRPC } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { campClockOf } from '@/utils/camp-clock';
import { queryAvailability } from '@/utils/query-availability';
import type React from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { useQuery, useQueryClient } from '@tanstack/react-query';

const foundEventsText: StaticTranslationString = {
  en: 'Found {{count}} event{{plural}} for ',
  de: '{{count}} Veranstaltung{{plural}} gefunden für ',
  fr: '{{count}} événement{{plural}} trouvé{{plural}} pour ',
};

const refreshFailedText: StaticTranslationString = {
  en: 'Could not refresh the programme.',
  de: 'Das Programm konnte nicht aktualisiert werden.',
  fr: 'Impossible d’actualiser le programme.',
};

interface ScheduleComponentProperties {
  /** the block open beside the list on a desktop, marked in it */
  openId?: string | undefined;
  /**
   * What a desktop shows beside the list while no block is open, given the block that matters
   * most on the day shown: the one running now, else the next, else the day's first. `undefined`
   * while the day has nothing to show.
   */
  renderBesideList?: ((suggestedId: string | undefined) => React.ReactNode) | undefined;
}

/**
 * Schedule component - fully client-side rendered.
 * Fetches data via tRPC and shows loading skeleton during fetch.
 */
export const ScheduleComponent: React.FC<ScheduleComponentProperties> = ({
  openId,
  renderBesideList,
}) => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const { starredEntries, toggleStar, syncStars } = useStar();
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const isOnline = useOnlineStatus();
  const now = useNow();
  const { syncFromServer, entries: localEntries } = useScheduleEntries();
  const { myQuartiere, myQuartierIds, scope, setScope } = useScheduleScope();

  // rendered from the persisted query cache at once, and refreshed as `query-client.ts` sets

  const entriesQuery = useQuery(trpc.schedule.getScheduleEntries.queryOptions());
  const { data: scheduleEntries, dataUpdatedAt: entriesFetchedAt } = entriesQuery;
  const availability = queryAvailability(entriesQuery);

  // Sync fresh server entries into local offline storage
  useEffect(() => {
    if (scheduleEntries != undefined && scheduleEntries.length > 0) {
      syncFromServer(scheduleEntries, entriesFetchedAt);
    }
  }, [scheduleEntries, entriesFetchedAt, syncFromServer]);

  // Combine network entries with local DB offline entries fallback
  const effectiveScheduleEntries = useMemo(() => {
    if (scheduleEntries && scheduleEntries.length > 0) {
      return scheduleEntries;
    }
    return localEntries;
  }, [scheduleEntries, localEntries]);

  // The own Quartier, or the whole camp. Entries that name no Quartier are for everybody.
  const scopedEntries = useMemo(
    () =>
      scope === 'mine'
        ? effectiveScheduleEntries.filter((entry) => isForQuartiere(entry, myQuartierIds))
        : effectiveScheduleEntries,
    [effectiveScheduleEntries, scope, myQuartierIds],
  );

  // "Für Leitende" is offered to the people who may read the part for Leitende
  const { data: leaderAccess } = useQuery(
    trpc.schedule.getLeaderAccess.queryOptions(undefined, {
      staleTime: 1000 * 60 * 5,
    }),
  );

  // keeps the notes a download saved up to date for the blocks nobody opens
  useSavedLeaderNotes();

  // Get enrolled courses
  const enrollmentsQuery = useQuery(
    trpc.schedule.getMyEnrollments.queryOptions(undefined, {
      staleTime: 1000 * 60 * 5,
    }),
  );
  const enrolledIds = useMemo(() => {
    const raw = enrollmentsQuery.data as unknown;
    return new Set(Array.isArray(raw) ? (raw as string[]) : []);
  }, [enrollmentsQuery.data]);

  const {
    currentDate,
    allDates,
    currentProgram: rawCurrentProgram,
    actions,
  } = useSchedule(scopedEntries);

  const {
    filters,
    handleFiltersChange,
    filteredEntries,
    hasActiveFilters,
    availableLocations,
    availableCategories,
  } = useScheduleFilters(rawCurrentProgram, starredEntries, scopedEntries);

  const currentProgram = useMemo(() => [...filteredEntries].sort(byStart), [filteredEntries]);
  const hasProgram = currentProgram.length > 0;
  // what the list shows as entries: the slots of a block count once, and a transfer is rail
  const shownCount = useMemo(
    () =>
      buildTimeline(currentProgram, { groupSlots: scope === 'all' }).filter(
        (item) => item.type !== 'transfer',
      ).length,
    [currentProgram, scope],
  );
  const viewToggles =
    myQuartiere.length > 0 ? (
      <ScheduleViewToggles
        myQuartiere={myQuartiere}
        scope={scope}
        onScopeChange={setScope}
        locale={locale}
      />
    ) : undefined;

  // "Now" is about today, whichever day the list shows and whatever it is filtered by.
  const { dayKey: todayKey, minutes: minutesOfDay } = campClockOf(now);
  const today = allDates.find((date) => dayKeyOf(date) === todayKey);
  const isToday = dayKeyOf(currentDate) === todayKey;
  // the whole day, whatever the list is filtered by: the note speaks for the day
  const provisional = useMemo(
    () =>
      provisionalOf(
        effectiveScheduleEntries.filter(
          (entry) => dayKeyOf(entry.timeslot.date) === dayKeyOf(currentDate),
        ),
        todayKey,
      ),
    [effectiveScheduleEntries, currentDate, todayKey],
  );
  // In the view of the whole camp several Quartiere have something on at once, so "now" stays
  // with the user's own Quartier whenever they have one.
  const nowAndNext = useMemo(
    () =>
      findNowAndNext(
        effectiveScheduleEntries.filter(
          (entry) =>
            dayKeyOf(entry.timeslot.date) === todayKey &&
            (myQuartierIds.size === 0 || isForQuartiere(entry, myQuartierIds)),
        ),
        minutesOfDay,
      ),
    [effectiveScheduleEntries, myQuartierIds, todayKey, minutesOfDay],
  );
  const running = nowAndNext.current ?? nowAndNext.next;

  // from what the list shows, so the block beside it is always one of its rows
  const suggestedId = useMemo(() => {
    if (renderBesideList === undefined) return;
    const shown = currentProgram.filter((entry) => kindOf(entry) !== 'transfer');
    const ofToday = isToday ? findNowAndNext(shown, minutesOfDay) : undefined;
    return (ofToday?.current ?? ofToday?.next ?? shown[0])?.id;
  }, [renderBesideList, currentProgram, isToday, minutesOfDay]);

  // Only entries people can enrol in have a status worth fetching
  const visibleCourseIds = useMemo(
    () => currentProgram.filter((entry) => entry.enable_enrolment === true).map(({ id }) => id),
    [currentProgram],
  );

  const totalEventsCount = currentProgram.length;

  let pluralSuffix = '';
  if (locale === 'de') {
    pluralSuffix = totalEventsCount === 1 ? '' : 'en';
  } else {
    pluralSuffix = totalEventsCount === 1 ? '' : 's';
  }

  // the header keeps its buttons while the list loads, so they do not pop in with it
  const headerActions = (
    <SetHeaderActions>
      <SearchHeaderButton
        label={programmeLabels.search[locale]}
        isOpen={isSearchOpen}
        onToggle={() => setIsSearchOpen((open) => !open)}
      />
      <FilterHeaderButton
        filters={filters}
        isOpen={isFilterOpen}
        onOpen={() => setIsFilterOpen(true)}
        locale={locale}
      />
    </SetHeaderActions>
  );

  const handleRefresh = useCallback(async (): Promise<void> => {
    await Promise.all([
      queryClient.invalidateQueries(
        { queryKey: trpc.schedule.pathKey(), refetchType: 'active' },
        { throwOnError: true },
      ),
      syncStars(),
    ]);
  }, [queryClient, syncStars, trpc]);

  // on a desktop the banner speaks for the block beside the list as well
  const ageText = useProgrammeAgeText(locale, openId ?? suggestedId);

  // Show loading skeleton while fetching data
  if (availability === 'loading' && effectiveScheduleEntries.length === 0) {
    return (
      <>
        {headerActions}
        <ScheduleLoadingSkeleton />
        {renderBesideList?.(suggestedId)}
      </>
    );
  }

  return (
    <>
      <SetOfflineNote note={ageText} />
      {/* outside the day's slide: its transform would pin a fixed pane to the list */}
      {renderBesideList?.(suggestedId)}
      <DateCarouselViewWrapper
        allDates={allDates}
        currentDate={currentDate}
        locale={locale}
        onDateSelect={actions.handleDateSelect}
        onRefresh={handleRefresh}
        refreshErrorMessage={refreshFailedText[locale]}
      >
        {headerActions}

        <SearchFilterBar
          filters={filters}
          onFiltersChange={handleFiltersChange}
          availableLocations={availableLocations}
          availableCategories={availableCategories}
          view={viewToggles}
          viewSummary={
            myQuartiere.length > 0 ? (
              <ScheduleViewSummary myQuartiere={myQuartiere} scope={scope} locale={locale} />
            ) : undefined
          }
          canFilterForLeaders={leaderAccess === true}
          shownCount={shownCount}
          isFilterOpen={isFilterOpen}
          onFilterOpenChange={setIsFilterOpen}
          isSearchOpen={isSearchOpen}
          className="mb-3"
        />

        {/* On another day: one line that says what is on, and the way back to today */}
        {!isToday && today !== undefined && running !== undefined && (
          <button
            type="button"
            onClick={() => actions.handleDateSelect(today)}
            className="focus-visible:focus-surface bg-quiet hover:bg-chip mb-3 flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3.5 py-2 text-left text-[13px] text-green-700 transition-colors"
          >
            <span className="min-w-0 truncate">
              {programmeLabels[nowAndNext.current === undefined ? 'upNext' : 'now'][locale]}:{' '}
              <span className="text-conveniat-green font-semibold">{running.title}</span>
            </span>
            <span className="text-conveniat-green shrink-0 font-semibold">
              {programmeLabels.today[locale]} ›
            </span>
          </button>
        )}

        {/* Results Summary */}
        {hasActiveFilters && hasProgram && (
          <div className="mb-3 text-[13px] font-medium text-green-700">
            <span>
              {foundEventsText[locale]
                .replace('{{count}}', String(totalEventsCount))
                .replace('{{plural}}', pluralSuffix)}
              {currentDate.toLocaleDateString(locale, {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
              })}
            </span>
          </div>
        )}

        {/* neither loaded nor kept on the phone: a day without programme would be a guess */}
        {effectiveScheduleEntries.length === 0 && (
          <QueryUnavailable
            query={entriesQuery}
            errorTitle={programmeLabels.loadFailed[locale]}
            locale={locale}
          />
        )}

        {hasProgram && (
          <ScheduleStatusProvider courseIds={visibleCourseIds} isOnline={isOnline}>
            {provisional.isWholeDay && (
              <ProvisionalNote about="day" locale={locale} className="mb-3" />
            )}
            <ScheduleList
              entries={currentProgram}
              enrolledIds={enrolledIds}
              starredIds={starredEntries}
              onToggleStar={toggleStar}
              myQuartierIds={myQuartierIds}
              groupSlots={scope === 'all'}
              provisionalIds={provisional.ids}
              now={isToday ? { dayKey: todayKey, minutes: minutesOfDay } : undefined}
              openId={openId ?? suggestedId}
            />
          </ScheduleStatusProvider>
        )}

        {!hasProgram && (availability === 'ready' || effectiveScheduleEntries.length > 0) && (
          <NoProgramPlaceholder filters={filters} onFiltersChange={handleFiltersChange} />
        )}
      </DateCarouselViewWrapper>
    </>
  );
};
