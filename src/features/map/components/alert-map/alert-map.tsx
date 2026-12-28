import type { AlertPin } from '@/features/map/components/alert-map/alert-pins';
import { AlertPins } from '@/features/map/components/alert-map/alert-pins';
import { MapLibreRenderer } from '@/features/map/components/map-renderer-wrapper';
import type { CeviLogoMarker, InitialMapPose } from '@/features/map/types/types';
import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { Maximize2, Minimize2 } from 'lucide-react';
import type React from 'react';

const enlargeText: StaticTranslationString = {
  de: 'Karte vergrössern',
  en: 'Enlarge the map',
  fr: 'Agrandir la carte',
};
const shrinkText: StaticTranslationString = {
  de: 'Karte verkleinern',
  en: 'Shrink the map',
  fr: 'Réduire la carte',
};

/** The Lagerplatz, until there is an alert to show. */
const CAMP_POSE: InitialMapPose = { initialMapCenter: [8.301_211, 46.502_822], zoom: 14.5 };
const NO_MARKERS: CeviLogoMarker[] = [];

interface AlertMapProperties {
  className?: string;
  pins: AlertPin[];
  selectedId: string | undefined;
  onSelect: (id: string) => void;
  isMaximized: boolean;
  onToggleMaximize: () => void;
  /** Shown instead of the map on a device that cannot draw it. */
  unavailableFallback?: React.ReactNode;
  locale: Locale;
  children?: React.ReactNode;
}

/** All alerts of the list on one map. */
export const AlertMap: React.FC<AlertMapProperties> = ({
  className,
  pins,
  selectedId,
  onSelect,
  isMaximized,
  onToggleMaximize,
  unavailableFallback,
  locale,
  children,
}) => {
  const Icon = isMaximized ? Minimize2 : Maximize2;
  const label = (isMaximized ? shrinkText : enlargeText)[locale];
  return (
    <div
      className={cn(
        'relative overflow-hidden [&_.maplibregl-ctrl-top-right]:top-[56px]!',
        // the map has light colours only, so the dark theme turns them round
        'dark:[&_.maplibregl-canvas]:hue-rotate-180 dark:[&_.maplibregl-canvas]:invert-90 dark:[&_.maplibregl-ctrl-group]:invert-90',
        className,
      )}
    >
      <MapLibreRenderer
        initialMapPose={CAMP_POSE}
        ceviLogoMarkers={NO_MARKERS}
        mapControlOptions={{ showNavigation: false }}
        hideDrawer
        disableUrlSync
        disableFlyTo
        unavailableFallback={unavailableFallback}
      >
        <AlertPins pins={pins} selectedId={selectedId} onSelect={onSelect} />
      </MapLibreRenderer>
      <button
        type="button"
        onClick={onToggleMaximize}
        aria-label={label}
        title={label}
        className="absolute top-[12px] right-[10px] z-10 flex size-[44px] cursor-pointer items-center justify-center rounded-[8px] border border-solid border-(--theme-elevation-150) bg-(--theme-elevation-0) text-(--theme-elevation-800) shadow-sm hover:bg-(--theme-elevation-50)"
      >
        <Icon className="size-[18px]" aria-hidden />
      </button>
      {children}
    </div>
  );
};
