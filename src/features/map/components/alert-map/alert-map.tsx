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

const NO_MARKERS: CeviLogoMarker[] = [];

/** The Karte's own style, whose tiles the phone keeps for offline use. */
const CAMP_MAP_STYLE = '/vector-map/camp_style.json';

interface AlertMapProperties {
  className?: string;
  /** The Lagerplatz as the Karte starts on it, until there is an alert to show. */
  initialMapPose: InitialMapPose;
  pins: AlertPin[];
  selectedId: string | undefined;
  onSelect: (id: string) => void;
  /** the strip above an alert on a phone grows to the whole screen and back; elsewhere none */
  isMaximized?: boolean;
  onToggleMaximize?: () => void;
  /** Shown instead of the map on a device that cannot draw it. */
  unavailableFallback?: React.ReactNode;
  locale: Locale;
  children?: React.ReactNode;
}

/** All alerts of the list on one map, on the Karte's own style. */
export const AlertMap: React.FC<AlertMapProperties> = ({
  className,
  initialMapPose,
  pins,
  selectedId,
  onSelect,
  isMaximized = false,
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
        'relative overflow-hidden [&_.maplibregl-ctrl-top-right]:top-[64px]!',
        className,
      )}
    >
      <MapLibreRenderer
        initialMapPose={initialMapPose}
        mapStyle={CAMP_MAP_STYLE}
        ceviLogoMarkers={NO_MARKERS}
        mapControlOptions={{ showNavigation: false }}
        hideDrawer
        disableUrlSync
        disableFlyTo
        unavailableFallback={unavailableFallback}
      >
        <AlertPins pins={pins} selectedId={selectedId} onSelect={onSelect} />
      </MapLibreRenderer>
      {onToggleMaximize !== undefined && (
        <button
          type="button"
          onClick={onToggleMaximize}
          aria-label={label}
          title={label}
          className="focus-visible:focus-surface hover:bg-quiet absolute top-[12px] right-[12px] z-10 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-white text-green-900 shadow-[0_1px_4px_rgba(0,0,0,0.2)]"
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </button>
      )}
      {children}
    </div>
  );
};
