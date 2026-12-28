'use client';

import { AppSearchBar } from '@/components/ui/app-search-bar';
import { Button } from '@/components/ui/buttons/button';
import type { UnavailableQuery } from '@/components/ui/query-unavailable';
import { useFitToSearchResults } from '@/features/map/hooks/use-fit-to-search-results';
import { useLocateControl, useLocateOnArrival } from '@/features/map/hooks/use-locate-control';
import type { CampMapAnnotationPoint, CampMapAnnotationPolygon } from '@/features/map/types/types';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { recheckNetwork } from '@/hooks/use-online-status';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { isUnavailable, queryAvailability } from '@/utils/query-availability';
import { retryButtonTranslation } from '@/utils/shared-translations';
import { cn } from '@/utils/tailwindcss-override';
import { Loader2, LocateFixed, LocateOff, RefreshCw } from 'lucide-react';
import type React from 'react';

const searchLabel: StaticTranslationString = {
  de: 'Ort oder Quartier suchen',
  en: 'Search for a place or Quartier',
  fr: 'Chercher un lieu ou un Quartier',
};

const locateLabel: StaticTranslationString = {
  de: 'Mein Standort',
  en: 'My location',
  fr: 'Ma position',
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
 * Over the top of the map: the search for a place or a Quartier, and the way to find oneself.
 * The map moves to what the search finds; a search that finds nothing, and a position that cannot
 * be found, say so under the row. So do places that could not be loaded: the map stays usable,
 * but a map without them would look like a camp without any.
 */
export const MapSearchRow: React.FC<{
  value: string;
  onSearch: (searchTerm: string) => void;
  results: readonly (CampMapAnnotationPoint | CampMapAnnotationPolygon)[];
  /** the query of the places on the map, all of which the search looks through */
  placesQuery: UnavailableQuery;
}> = ({ value, onSearch, results, placesQuery }) => {
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const { locate, tryLocate, state: locateState } = useLocateControl();
  useLocateOnArrival(tryLocate);
  useFitToSearchResults(value, results);

  let message: string | undefined;
  if (locateState === 'denied') message = locateDeniedLabel[locale];
  if (locateState === 'unavailable') message = locateUnavailableLabel[locale];
  const placesAvailability = queryAvailability(placesQuery);
  if (placesAvailability === 'ready' && value.trim() !== '' && results.length === 0) {
    message = noResultsLabel[locale].replace('{{term}}', value.trim());
  }

  let LocateIcon = LocateFixed;
  if (locateState === 'searching') LocateIcon = Loader2;
  if (locateState === 'denied' || locateState === 'unavailable') LocateIcon = LocateOff;

  return (
    <div className="absolute top-[calc(0.75rem+var(--app-logo-overhang,0px))] right-4 left-4 z-50">
      <div className="flex items-center gap-2">
        {/* the app's search, white with a line as on the grey page, floating over the map */}
        <AppSearchBar
          onPage
          placeholder={searchLabel[locale]}
          value={value}
          onChange={(event) => onSearch(event.target.value)}
          onClear={() => onSearch('')}
          className={cn('flex-1', floatingClassName)}
        />
        <button
          type="button"
          onClick={locate}
          aria-label={locateLabel[locale]}
          aria-pressed={locateState === 'active'}
          aria-busy={locateState === 'searching'}
          className={cn(
            'flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors',
            floatingClassName,
            locateState === 'active'
              ? 'bg-conveniat-green focus-visible:focus-surface-filled text-white hover:bg-green-700'
              : 'hover:bg-quiet focus-visible:focus-surface text-green-900',
          )}
        >
          <LocateIcon
            className={cn('h-5 w-5', locateState === 'searching' && 'animate-spin')}
            aria-hidden="true"
          />
        </button>
      </div>
      <p
        role="status"
        className={cn(
          'mt-2 w-fit max-w-full rounded-full px-3.5 py-2 text-[13px] font-medium',
          floatingClassName,
          locateState === 'denied' || locateState === 'unavailable'
            ? 'text-danger-text'
            : 'text-green-900',
          message === undefined && 'sr-only',
        )}
      >
        {message}
      </p>
      {isUnavailable(placesAvailability) && (
        <div
          role="status"
          className={cn(
            // clear of the map's controls on the right
            'mt-2 flex w-fit max-w-[calc(100%-3.25rem)] items-center rounded-full pl-3.5 text-[13px] font-medium text-green-900',
            floatingClassName,
          )}
        >
          {(placesAvailability === 'offline' ? placesOfflineLabel : placesLoadFailedLabel)[locale]}
          <Button
            variant="plain"
            size="touchIcon"
            className="rounded-full"
            onClick={() => {
              if (placesAvailability === 'offline') recheckNetwork();
              void placesQuery.refetch();
            }}
            disabled={placesQuery.isFetching}
            aria-label={retryButtonTranslation[locale]}
          >
            <RefreshCw
              className={cn(placesQuery.isFetching && 'animate-spin')}
              aria-hidden="true"
            />
          </Button>
        </div>
      )}
    </div>
  );
};
