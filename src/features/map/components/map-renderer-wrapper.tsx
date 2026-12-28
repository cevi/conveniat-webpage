'use client';

import { useDelayedVisibility } from '@/features/map/hooks/use-delayed-visibility';
import { useIntersectionObserver } from '@/features/map/hooks/use-intersection-observer';
import type {
  CampMapAnnotationPoint,
  CampMapAnnotationPolygon,
  CeviLogoMarker,
  InitialMapPose,
  MapControlOptions,
} from '@/features/map/types/types';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { Loader2 } from 'lucide-react';
import dynamic from 'next/dynamic';
import type React from 'react';
import { Suspense, useRef } from 'react';

const mapLoadingText: StaticTranslationString = {
  en: 'Loading map …',
  de: 'Karte wird geladen …',
  fr: 'Chargement de la carte …',
};

/** The ground of `camp_style.json`, so the map's box has one colour from the first frame on. */
const mapGroundClassName = 'bg-[#F6F7F2]';

const LOADING_NOTICE_DELAY_MS = 500;

/** The map's empty ground, with a word on what is coming once that takes a moment. */
const MapLoadingFallback: React.FC = () => {
  const locale = (useCurrentLocale(i18nConfig) as Locale | undefined) ?? 'de';
  const isSlow = useDelayedVisibility(LOADING_NOTICE_DELAY_MS);
  return (
    <div
      role="status"
      className={cn('flex h-full w-full items-center justify-center', mapGroundClassName)}
    >
      {isSlow && (
        <p className="flex items-center gap-2 rounded-full bg-white px-3.5 py-2 text-[13px] font-medium text-green-700 shadow-[0_2px_10px_rgba(0,0,0,0.15)]">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          {mapLoadingText[locale]}
        </p>
      )}
    </div>
  );
};

const LazyMapLibreRenderer = dynamic(
  () => import('@/features/map/components/maplibre-renderer/map-renderer'),
  {
    ssr: false,
  },
);

const MiniMapLoadingFallback: React.FC = () => (
  <div className={cn('h-full w-full', mapGroundClassName)} />
);

const LazyMiniMapLibreRenderer = dynamic(
  () => import('@/features/map/components/maplibre-renderer/map-renderer'),
  {
    ssr: false,
  },
);

export interface MapLibreRendererProperties {
  initialMapPose: InitialMapPose;
  ceviLogoMarkers: CeviLogoMarker[];
  /** The only places to show. The map shows every place of the camp when both lists are omitted. */
  campMapAnnotationPoints?: CampMapAnnotationPoint[];
  campMapAnnotationPolygons?: CampMapAnnotationPolygon[];
  limitUsage?: boolean;
  /** URL of the MapLibre style; the swisstopo base map when omitted. */
  mapStyle?: string;
  validateStyle?: boolean;
  mapControlOptions?: MapControlOptions;
  selectedAnnotationId?: string;
  hideDrawer?: boolean;
  disableUrlSync?: boolean;
  disableFlyTo?: boolean;
  enableSearch?: boolean;
  /** Rendered instead of the map when it cannot be initialized on this device. */
  unavailableFallback?: React.ReactNode;
}

export const MapLibreRenderer = ({
  initialMapPose,
  ceviLogoMarkers,
  campMapAnnotationPoints,
  campMapAnnotationPolygons,
  limitUsage = true,
  validateStyle = true,
  mapControlOptions,
  selectedAnnotationId,
  hideDrawer,
  disableUrlSync,
  disableFlyTo,
  enableSearch,
  unavailableFallback,
  mapStyle,
  children,
}: MapLibreRendererProperties & {
  /** What a page draws on its map; it reaches the map with `useMap`. */
  children?: React.ReactNode;
}): React.JSX.Element => {
  const reference = useRef<HTMLDivElement>(null);
  const isVisible = useIntersectionObserver(reference);

  return (
    // the panel of a place docks to this box on a desktop
    <div ref={reference} className={cn('relative h-full w-full', mapGroundClassName)}>
      {isVisible ? (
        <Suspense fallback={<MapLoadingFallback />}>
          <LazyMapLibreRenderer
            initialMapPose={initialMapPose}
            ceviLogoMarkers={ceviLogoMarkers}
            {...(campMapAnnotationPoints !== undefined && { campMapAnnotationPoints })}
            {...(campMapAnnotationPolygons !== undefined && { campMapAnnotationPolygons })}
            limitUsage={limitUsage}
            validateStyle={validateStyle}
            mapControlOptions={mapControlOptions}
            {...(selectedAnnotationId !== undefined && { selectedAnnotationId })}
            {...(hideDrawer !== undefined && { hideDrawer })}
            {...(disableUrlSync !== undefined && { disableUrlSync })}
            {...(disableFlyTo !== undefined && { disableFlyTo })}
            {...(enableSearch !== undefined && { enableSearch })}
            {...(unavailableFallback !== undefined && { unavailableFallback })}
            {...(mapStyle !== undefined && { mapStyle })}
          >
            {children}
          </LazyMapLibreRenderer>
        </Suspense>
      ) : (
        <MapLoadingFallback />
      )}
    </div>
  );
};

export const MiniMapLibreRenderer = ({
  initialMapPose,
  ceviLogoMarkers,
  campMapAnnotationPoints,
  campMapAnnotationPolygons,
  limitUsage = true,
  validateStyle = true,
  mapControlOptions,
  selectedAnnotationId,
  hideDrawer,
  disableUrlSync,
  disableFlyTo,
  enableSearch,
  unavailableFallback,
  mapStyle,
}: MapLibreRendererProperties): React.JSX.Element => {
  const reference = useRef<HTMLDivElement>(null);
  const isVisible = useIntersectionObserver(reference);

  return (
    // the panel of a place docks to this box on a desktop
    <div ref={reference} className={cn('relative h-full w-full', mapGroundClassName)}>
      {isVisible ? (
        <Suspense fallback={<MiniMapLoadingFallback />}>
          <LazyMiniMapLibreRenderer
            initialMapPose={initialMapPose}
            ceviLogoMarkers={ceviLogoMarkers}
            {...(campMapAnnotationPoints !== undefined && { campMapAnnotationPoints })}
            {...(campMapAnnotationPolygons !== undefined && { campMapAnnotationPolygons })}
            limitUsage={limitUsage}
            validateStyle={validateStyle}
            mapControlOptions={mapControlOptions}
            {...(selectedAnnotationId !== undefined && { selectedAnnotationId })}
            {...(hideDrawer !== undefined && { hideDrawer })}
            {...(disableUrlSync !== undefined && { disableUrlSync })}
            {...(disableFlyTo !== undefined && { disableFlyTo })}
            {...(enableSearch !== undefined && { enableSearch })}
            {...(unavailableFallback !== undefined && { unavailableFallback })}
            {...(mapStyle !== undefined && { mapStyle })}
          />
        </Suspense>
      ) : (
        <MiniMapLoadingFallback />
      )}
    </div>
  );
};
