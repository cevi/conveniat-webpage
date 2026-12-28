'use client';

import { AppSearchBar } from '@/components/ui/app-search-bar';
import { MapLocateNotice } from '@/features/map/components/map-locate-notice';
import { useFitToSearchResults } from '@/features/map/hooks/use-fit-to-search-results';
import {
  type LocateState,
  useLocateControl,
  useLocateOnArrival,
} from '@/features/map/hooks/use-locate-control';
import type { CampMapAnnotationPoint, CampMapAnnotationPolygon } from '@/features/map/types/types';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { Loader2, LocateFixed, LocateOff } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';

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

const floatingClassName = 'bg-white shadow-[0_2px_10px_rgba(0,0,0,0.15)]';

/**
 * Over the top of the map: the search for a place or a Quartier, and the way to find oneself.
 * The map moves to what the search finds; a search that finds nothing, and a position that cannot
 * be found, say so under the row.
 */
export const MapSearchRow: React.FC<{
  value: string;
  onSearch: (searchTerm: string) => void;
  results: readonly (CampMapAnnotationPoint | CampMapAnnotationPolygon)[];
  campCenter: [number, number];
}> = ({ value, onSearch, results, campCenter }) => {
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const { locate, tryLocate, state: locateState, distanceKm } = useLocateControl(campCenter);
  const [dismissedState, setDismissedState] = useState<LocateState | undefined>();
  useLocateOnArrival(tryLocate);
  useFitToSearchResults(value, results);

  let message: string | undefined;
  if (value.trim() !== '' && results.length === 0) {
    message = noResultsLabel[locale].replace('{{term}}', value.trim());
  }

  const isLocated = locateState === 'active' || locateState === 'far';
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
          onClick={() => {
            setDismissedState(undefined);
            locate();
          }}
          aria-label={locateLabel[locale]}
          aria-pressed={isLocated}
          aria-busy={locateState === 'searching'}
          className={cn(
            'flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors',
            floatingClassName,
            isLocated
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
          'mt-2 w-fit max-w-full rounded-full px-3.5 py-2 text-[13px] font-medium text-green-900',
          floatingClassName,
          message === undefined && 'sr-only',
        )}
      >
        {message}
      </p>
      <div role="status">
        {locateState !== dismissedState && (
          <MapLocateNotice
            state={locateState}
            distanceKm={distanceKm}
            onDismiss={() => setDismissedState(locateState)}
          />
        )}
      </div>
    </div>
  );
};
