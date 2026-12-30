'use client';

import { AppSearchBar } from '@/components/ui/app-search-bar';
import type { UnavailableQuery } from '@/components/ui/query-unavailable';
import { MapCornerButtons } from '@/features/map/components/map-corner-buttons';
import { MapFilterChip } from '@/features/map/components/map-filter-chip';
import { MapLocateNotice } from '@/features/map/components/map-locate-notice';
import { MapSearchList } from '@/features/map/components/map-search-list';
import { useFitToSearchResults } from '@/features/map/hooks/use-fit-to-search-results';
import {
  type LocateState,
  useLocateControl,
  useLocateOnArrival,
} from '@/features/map/hooks/use-locate-control';
import type { CampMapAnnotationPolygon } from '@/features/map/types/types';
import { MAP_SEARCH_ATTRIBUTE } from '@/features/map/utils/annotation-focus';
import type { MapFilter, MapFilterId, MapPlace } from '@/features/map/utils/map-filters';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { recheckNetwork } from '@/hooks/use-online-status';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { isUnavailable, queryAvailability } from '@/utils/query-availability';
import { retryButtonTranslation } from '@/utils/shared-translations';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';
import { useLayoutEffect, useRef, useState } from 'react';

const searchLabel: StaticTranslationString = {
  de: 'Ort oder Quartier suchen',
  en: 'Search for a place or Quartier',
  fr: 'Chercher un lieu ou un Quartier',
};

const filtersLabel: StaticTranslationString = {
  de: 'Orte filtern',
  en: 'Filter places',
  fr: 'Filtrer les lieux',
};

const onePlaceLabel: StaticTranslationString = {
  de: '1 Ort',
  en: '1 place',
  fr: '1 lieu',
};

const placesLabel: StaticTranslationString = {
  de: '{{count}} Orte',
  en: '{{count}} places',
  fr: '{{count}} lieux',
};

const resetLabel: StaticTranslationString = {
  de: 'Zurücksetzen',
  en: 'Reset',
  fr: 'Réinitialiser',
};

const clearSearchLabel: StaticTranslationString = {
  de: 'Suche löschen',
  en: 'Clear search',
  fr: 'Effacer la recherche',
};

const noResultsLabel: StaticTranslationString = {
  de: 'Kein Ort gefunden für «{{term}}»',
  en: 'No place found for “{{term}}”',
  fr: 'Aucun lieu trouvé pour « {{term}} »',
};

const placesLoadFailedLabel: StaticTranslationString = {
  de: 'Die Orte konnten nicht geladen werden.',
  en: 'The places could not be loaded.',
  fr: "Les lieux n'ont pas pu être chargés.",
};

const placesOfflineLabel: StaticTranslationString = {
  de: 'Offline: Die Orte sind nicht geladen.',
  en: 'Offline: the places are not loaded.',
  fr: 'Hors ligne : lieux non chargés.',
};

const floatingClassName = 'bg-white shadow-[0_2px_10px_rgba(0,0,0,0.15)]';

interface StatusAction {
  label: string;
  onClick: () => void;
  /** it is at work already */
  isBusy?: boolean;
}

/**
 * A line floating under the chips, with the way out next to it. The status stays in the page
 * without a message, so a screen reader hears the next one.
 */
const FloatingStatus: React.FC<{
  message: string | undefined;
  action?: StatusAction | undefined;
  /** only for a screen reader, where the page shows the same in another way */
  isSpokenOnly?: boolean;
}> = ({ message, action, isSpokenOnly = false }) => (
  <div
    className={cn(
      'pointer-events-auto mx-[16px] mt-[4px] flex min-h-[36px] w-fit max-w-[calc(100%-32px)] items-center gap-[8px] rounded-[18px] px-[14px] text-[13px] font-semibold text-green-900',
      floatingClassName,
      (message === undefined || isSpokenOnly) && 'sr-only',
    )}
  >
    <p role="status" className="min-w-0 py-[8px] leading-[20px] [overflow-wrap:anywhere]">
      {message}
    </p>
    {message !== undefined && action !== undefined && !isSpokenOnly && (
      <>
        <span aria-hidden="true" className="text-green-300">
          ·
        </span>
        <button
          type="button"
          onClick={action.onClick}
          disabled={action.isBusy}
          className="text-conveniat-green focus-visible:focus-text relative shrink-0 cursor-pointer underline underline-offset-[3px] before:absolute before:-inset-x-[6px] before:-inset-y-[12px] disabled:cursor-default disabled:opacity-50"
        >
          {action.label}
        </button>
      </>
    )}
  </div>
);

/**
 * Says on the map's box how far down the controls at its top reach, for what stands below them:
 * they grow with the count of a filter and with a notice.
 */
const useSearchBottomVariable = (): React.RefObject<HTMLDivElement | null> => {
  const reference = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = reference.current;
    const box = element?.parentElement;
    if (element === null || box === null || box === undefined) return;
    const publish = (): void =>
      box.style.setProperty(
        '--map-search-bottom',
        `calc(12px + var(--app-logo-overhang, 0px) + ${element.offsetHeight}px)`,
      );
    publish();
    const observer = new ResizeObserver(publish);
    observer.observe(element);
    return (): void => {
      observer.disconnect();
      box.style.removeProperty('--map-search-bottom');
    };
  }, []);
  return reference;
};

/** Takes the focus off the search field, which puts the keyboard of a phone away. */
const closeKeyboard = (): void => {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
};

/** The arrow keys walk from the search field through the list under it and back. */
const moveThroughList = (event: React.KeyboardEvent<HTMLElement>): void => {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  const stops = [...event.currentTarget.querySelectorAll<HTMLElement>('input, li > button')];
  const position = event.target instanceof HTMLElement ? stops.indexOf(event.target) : -1;
  const next = stops[position + (event.key === 'ArrowDown' ? 1 : -1)];
  if (position === -1 || next === undefined) return;
  event.preventDefault();
  next.focus();
};

/**
 * Over the map: the search for a place or a Quartier, the filters under it, and the buttons in
 * the corner. While the user types, the places found stand in a list and the map stays where it
 * is. It moves once: to the place chosen from the list, to all of them, or to what a filter
 * finds. A filter says how many places it found, a search that finds nothing says so, and both
 * offer the way back. Places that could not be loaded are said as well: a map without them would
 * look like a camp without any.
 */
export const MapSearchRow: React.FC<{
  value: string;
  onSearch: (searchTerm: string) => void;
  /** what the search and the filter leave of the places, the best match first */
  results: readonly MapPlace[];
  /** the areas of the whole map, to tell a Quartierplatz */
  areas: readonly CampMapAnnotationPolygon[];
  /** the user is typing: the results are listed, not yet shown on the map */
  isListOpen: boolean;
  onChoose: (place: MapPlace) => void;
  /** the search whose results the map shows, all of them */
  shownTerm: string;
  onShowAll: () => void;
  /** the query of the places on the map, all of which the search looks through */
  placesQuery: UnavailableQuery;
  filters: readonly MapFilter[];
  activeFilter: MapFilterId | undefined;
  onFilter: (filterId?: MapFilterId) => void;
  /** the map stays here when the user is far away */
  campCenter: [number, number];
  /** on a desktop the panel of a place is open under the search, which then stands on it */
  isOnPanel?: boolean;
  /** more chips at the end of the row, for what is not a kind of place */
  extraChips?: React.ReactNode;
}> = ({
  value,
  onSearch,
  results,
  areas,
  isListOpen,
  onChoose,
  shownTerm,
  onShowAll,
  placesQuery,
  filters,
  activeFilter,
  onFilter,
  campCenter,
  isOnPanel = false,
  extraChips,
}) => {
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const { locate, tryLocate, state: locateState, distanceKm } = useLocateControl(campCenter);
  const [dismissedState, setDismissedState] = useState<LocateState | undefined>();
  // "Weg anzeigen" looks for the position with the same control, and its answer is new as well
  if (locateState === 'searching' && dismissedState !== undefined) setDismissedState(undefined);
  const reference = useSearchBottomVariable();
  useLocateOnArrival(tryLocate);
  useFitToSearchResults(shownTerm, results, activeFilter);

  const term = value.trim();
  const placesAvailability = queryAvailability(placesQuery);
  // takes away whatever narrows the places, the search and the filter together
  const startOver: StatusAction = {
    label: (activeFilter === undefined ? clearSearchLabel : resetLabel)[locale],
    onClick: (): void => {
      if (term !== '') onSearch('');
      if (activeFilter !== undefined) onFilter();
    },
  };
  const isListed = isListOpen && results.length > 0;
  let message: string | undefined;
  let action = startOver;
  if (isUnavailable(placesAvailability)) {
    const isOffline = placesAvailability === 'offline';
    message = (isOffline ? placesOfflineLabel : placesLoadFailedLabel)[locale];
    action = {
      label: retryButtonTranslation[locale],
      onClick: (): void => {
        if (isOffline) recheckNetwork();
        void placesQuery.refetch();
      },
      isBusy: placesQuery.isFetching,
    };
  } else if (placesAvailability === 'ready' && term !== '' && results.length === 0) {
    message = noResultsLabel[locale].replace('{{term}}', () => term);
  } else if (isListed || shownTerm !== '' || activeFilter !== undefined) {
    message =
      results.length === 1
        ? onePlaceLabel[locale]
        : placesLabel[locale].replace('{{count}}', String(results.length));
  }

  const choose = (place: MapPlace): void => {
    closeKeyboard();
    onChoose(place);
  };
  const showAll = (): void => {
    closeKeyboard();
    onShowAll();
  };

  return (
    <>
      {/* the map fades out behind the search and the chips, which would be lost on it */}
      <div
        aria-hidden="true"
        className="from-map-ground pointer-events-none absolute inset-x-0 top-0 z-30 h-[calc(108px+var(--app-logo-overhang,0px))] bg-linear-to-b from-80% to-transparent xl:hidden"
      />
      {/* Only the controls take a tap: between them it goes to the map. On a desktop they lie above
          the panel of a place (z-110), on a phone a sheet pulled up covers them. */}
      <div
        ref={reference}
        {...{ [MAP_SEARCH_ATTRIBUTE]: '' }}
        onKeyDown={moveThroughList}
        className="pointer-events-none absolute top-[calc(12px+var(--app-logo-overhang,0px))] right-0 left-0 z-50 xl:right-auto xl:z-[111] xl:w-[380px]"
      >
        {/* the app's search, white with a line as on the grey page, floating over the map */}
        <form
          role="search"
          autoComplete="off"
          onSubmit={(event) => {
            event.preventDefault();
            const [first] = results;
            if (!isListed || first === undefined) closeKeyboard();
            else if (results.length === 1) choose(first);
            else showAll();
          }}
        >
          <AppSearchBar
            onPage
            placeholder={searchLabel[locale]}
            value={value}
            onChange={(event) => onSearch(event.target.value)}
            onClear={() => onSearch('')}
            className={cn(
              'pointer-events-auto mx-[16px]',
              floatingClassName,
              isOnPanel && 'xl:bg-quiet xl:border-transparent xl:shadow-none',
            )}
          />
        </form>
        <div
          role="group"
          aria-label={filtersLabel[locale]}
          // One row to swipe on a phone. A mouse cannot, so on a desktop the row wraps.
          // The extra chips decide themselves whether they show, so only the row knows it is empty
          className="pointer-events-auto flex w-fit max-w-full scroll-px-[16px] [scrollbar-width:none] gap-[8px] overflow-x-auto overscroll-x-contain px-[16px] py-[4px] empty:hidden motion-safe:scroll-smooth xl:flex-wrap xl:gap-x-[6px] xl:gap-y-0 xl:overflow-visible [&::-webkit-scrollbar]:hidden"
        >
          {filters.map(({ id, label, Icon }) => (
            <MapFilterChip
              key={id}
              label={label[locale]}
              Icon={Icon}
              chosen={id === activeFilter}
              onClick={() => onFilter(id === activeFilter ? undefined : id)}
              {...(id === 'favourites' && { iconClassName: 'fill-amber-500 text-amber-700' })}
            />
          ))}
          {extraChips}
        </div>
        <FloatingStatus message={message} action={action} isSpokenOnly={isListed} />
        <div role="status" className="pointer-events-auto mx-[16px]">
          {locateState !== dismissedState && (
            <MapLocateNotice
              state={locateState}
              distanceKm={distanceKm}
              onDismiss={() => setDismissedState(locateState)}
            />
          )}
        </div>
        {isListed && (
          <MapSearchList
            places={results}
            term={term}
            areas={areas}
            locale={locale}
            onChoose={choose}
            onShowAll={showAll}
          />
        )}
      </div>
      <MapCornerButtons
        locate={() => {
          setDismissedState(undefined);
          locate();
        }}
        locateState={locateState}
      />
    </>
  );
};
