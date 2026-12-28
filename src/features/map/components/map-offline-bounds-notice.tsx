'use client';

import { Button } from '@/components/ui/buttons/button';
import { useMap } from '@/features/map/components/maplibre-renderer/map-context-provider';
import type { InitialMapPose } from '@/features/map/types/types';
import { BELOW_MAP_SEARCH } from '@/features/map/utils/annotation-focus';
import { isOutsideOfflineCampBounds } from '@/features/map/utils/offline-camp-bounds';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { useOnlineStatus } from '@/hooks/use-online-status';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { Tent, WifiOff } from 'lucide-react';
import type { Map as MapLibre } from 'maplibre-gl';
import type React from 'react';
import { useCallback, useSyncExternalStore } from 'react';

const onlyCampOfflineText: StaticTranslationString = {
  de: 'Offline ist nur der Lagerplatz verfügbar',
  en: 'Only the campsite is available offline',
  fr: 'Seul le terrain de camp est disponible hors ligne',
};

const backToCampLabel: StaticTranslationString = {
  de: 'Zurück zum Lagerplatz',
  en: 'Back to campsite',
  fr: 'Retour au terrain de camp',
};

/** Whether the map rests on a spot without offline tiles, checked each time it stops moving. */
const useIsOutsideOfflineCamp = (
  map: MapLibre | undefined,
  campCenter: [number, number],
): boolean => {
  const subscribe = useCallback(
    (onChange: () => void): (() => void) => {
      map?.on('moveend', onChange);
      return (): void => {
        map?.off('moveend', onChange);
      };
    },
    [map],
  );
  return useSyncExternalStore(
    subscribe,
    () => map !== undefined && isOutsideOfflineCampBounds(map.getCenter(), campCenter),
    () => false,
  );
};

/**
 * Says why the map is empty when the user moved it away from the Lagerplatz without a connection,
 * and leads back to where the map has a picture.
 */
export const MapOfflineBoundsNotice: React.FC<{ initialMapPose: InitialMapPose }> = ({
  initialMapPose,
}) => {
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const map = useMap();
  const isOnline = useOnlineStatus();
  const isOutside = useIsOutsideOfflineCamp(map, initialMapPose.initialMapCenter);

  const returnToCamp = (): void => {
    // MapLibre jumps instead of flying when the user prefers reduced motion
    map?.flyTo({
      center: initialMapPose.initialMapCenter,
      zoom: initialMapPose.zoom,
      bearing: initialMapPose.bearing ?? 0,
    });
  };

  return (
    // below the search and the chips, and whatever they say under them
    <div
      role="status"
      className="absolute right-6 left-6 z-30 mx-auto max-w-sm"
      style={{ top: BELOW_MAP_SEARCH }}
    >
      {!isOnline && isOutside && (
        <div className="border-line bg-quiet flex flex-col gap-3 rounded-[14px] border p-3.5 shadow-[0_2px_10px_rgba(0,0,0,0.15)]">
          <p className="flex items-center justify-center gap-2 text-[15px] font-semibold text-green-900">
            <WifiOff className="h-5 w-5 shrink-0 text-green-500" aria-hidden="true" />
            {onlyCampOfflineText[locale]}
          </p>
          <Button variant="primary" size="touch" className="w-full" onClick={returnToCamp}>
            <Tent aria-hidden="true" />
            {backToCampLabel[locale]}
          </Button>
        </div>
      )}
    </div>
  );
};
