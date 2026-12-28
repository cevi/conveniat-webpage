'use client';

import { AppSearchBar } from '@/components/ui/app-search-bar';
import { MapCornerButtons } from '@/features/map/components/map-corner-buttons';
import { MapFilterChip } from '@/features/map/components/map-filter-chip';
import { useFitToSearchResults } from '@/features/map/hooks/use-fit-to-search-results';
import { useLocateControl, useLocateOnArrival } from '@/features/map/hooks/use-locate-control';
import type { CampMapAnnotationPoint, CampMapAnnotationPolygon } from '@/features/map/types/types';
import type { MapFilter, MapFilterId } from '@/features/map/utils/map-filters';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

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

const locateDeniedLabel: StaticTranslationString = {
  de: 'Der Standortzugriff ist blockiert. Erlaube ihn in den Einstellungen.',
  en: 'Location access is blocked. Allow it in the settings.',
  fr: "L'accès à la position est bloqué. Autorise-le dans les réglages.",
};

const locateUnavailableLabel: StaticTranslationString = {
  de: 'Dein Standort ist gerade nicht verfügbar.',
  en: 'Your location is not available right now.',
  fr: "Ta position n'est pas disponible pour le moment.",
};

const floatingClassName = 'bg-white shadow-[0_2px_10px_rgba(0,0,0,0.15)]';

/**
 * A line floating under the chips, with the way out next to it. The status stays in the page
 * without a message, so a screen reader hears the next one.
 */
const FloatingStatus: React.FC<{
  message: string | undefined;
  className?: string;
  action?: { label: string; onClick: () => void } | undefined;
}> = ({ message, className, action }) => (
  <div
    className={cn(
      'pointer-events-auto mx-[16px] mt-[4px] flex min-h-[36px] w-fit max-w-[calc(100%-32px)] items-center gap-[8px] rounded-[18px] px-[14px] text-[13px] font-semibold text-green-900',
      floatingClassName,
      className,
      message === undefined && 'sr-only',
    )}
  >
    <p role="status" className="min-w-0 py-[8px] leading-[20px] [overflow-wrap:anywhere]">
      {message}
    </p>
    {message !== undefined && action !== undefined && (
      <>
        <span aria-hidden="true" className="text-green-300">
          ·
        </span>
        <button
          type="button"
          onClick={action.onClick}
          className="text-conveniat-green focus-visible:focus-text relative shrink-0 cursor-pointer underline underline-offset-[3px] before:absolute before:-inset-x-[6px] before:-inset-y-[12px]"
        >
          {action.label}
        </button>
      </>
    )}
  </div>
);

/**
 * Over the map: the search for a place or a Quartier, the filters under it, and the buttons in
 * the corner. The map moves to what the search or a filter finds. A filter says how many places
 * it found, a search that finds nothing says so, and both offer the way back.
 */
export const MapSearchRow: React.FC<{
  value: string;
  onSearch: (searchTerm: string) => void;
  results: readonly (CampMapAnnotationPoint | CampMapAnnotationPolygon)[];
  filters: readonly MapFilter[];
  activeFilter: MapFilterId | undefined;
  onFilter: (filterId?: MapFilterId) => void;
  /** more chips at the end of the row, for what is not a kind of place */
  extraChips?: React.ReactNode;
}> = ({ value, onSearch, results, filters, activeFilter, onFilter, extraChips }) => {
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const { locate, tryLocate, state: locateState } = useLocateControl();
  useLocateOnArrival(tryLocate);
  useFitToSearchResults(value, results, activeFilter);

  const term = value.trim();
  const resetFilter = { label: resetLabel[locale], onClick: (): void => onFilter() };
  let message: string | undefined;
  let action = resetFilter;
  if (term !== '' && results.length === 0) {
    message = noResultsLabel[locale].replace('{{term}}', () => term);
    action =
      activeFilter === undefined
        ? { label: clearSearchLabel[locale], onClick: (): void => onSearch('') }
        : {
            label: resetLabel[locale],
            onClick: (): void => {
              onSearch('');
              onFilter();
            },
          };
  } else if (activeFilter !== undefined) {
    message =
      results.length === 1
        ? onePlaceLabel[locale]
        : placesLabel[locale].replace('{{count}}', String(results.length));
  }

  let locateMessage: string | undefined;
  if (locateState === 'denied') locateMessage = locateDeniedLabel[locale];
  if (locateState === 'unavailable') locateMessage = locateUnavailableLabel[locale];

  return (
    <>
      {/* the map fades out behind the search and the chips, which would be lost on it */}
      <div
        aria-hidden="true"
        className="from-page pointer-events-none absolute inset-x-0 top-0 z-30 h-[calc(120px+var(--app-logo-overhang,0px))] bg-linear-to-b from-80% to-transparent xl:hidden"
      />
      {/* only the controls take a tap: between them it goes to the map */}
      <div className="pointer-events-none absolute top-[calc(12px+var(--app-logo-overhang,0px))] right-0 left-0 z-50 xl:right-auto xl:w-[380px]">
        {/* the app's search, white with a line as on the grey page, floating over the map */}
        <AppSearchBar
          onPage
          placeholder={searchLabel[locale]}
          value={value}
          onChange={(event) => onSearch(event.target.value)}
          onClear={() => onSearch('')}
          className={cn('pointer-events-auto mx-[16px]', floatingClassName)}
        />
        {(filters.length > 0 || Boolean(extraChips)) && (
          <div
            role="group"
            aria-label={filtersLabel[locale]}
            className="pointer-events-auto flex w-fit max-w-full [scrollbar-width:none] gap-[8px] overflow-x-auto overscroll-x-contain px-[16px] py-[4px] [&::-webkit-scrollbar]:hidden"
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
        )}
        <FloatingStatus message={message} action={action} />
        <FloatingStatus message={locateMessage} className="text-danger-text" />
      </div>
      <MapCornerButtons locate={locate} locateState={locateState} />
    </>
  );
};
