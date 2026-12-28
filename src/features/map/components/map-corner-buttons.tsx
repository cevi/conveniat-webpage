'use client';

import { useMap } from '@/features/map/components/maplibre-renderer/map-context-provider';
import type { LocateState } from '@/features/map/hooks/use-locate-control';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { Loader2, LocateFixed, LocateOff, Minus, Plus } from 'lucide-react';
import type React from 'react';
import { useEffect } from 'react';

const locateLabel: StaticTranslationString = {
  de: 'Mein Standort',
  en: 'My location',
  fr: 'Ma position',
};

const zoomInLabel: StaticTranslationString = {
  de: 'Vergrössern',
  en: 'Zoom in',
  fr: 'Zoomer',
};

const zoomOutLabel: StaticTranslationString = {
  de: 'Verkleinern',
  en: 'Zoom out',
  fr: 'Dézoomer',
};

/** Set on the map's container while these buttons are shown: the compass stands on top of them. */
const CORNER_BUTTONS_CLASS = 'map-has-corner-buttons';

const useCompassAboveButtons = (): void => {
  const map = useMap();
  useEffect(() => {
    if (map === undefined) return;
    const { classList } = map.getContainer();
    classList.add(CORNER_BUTTONS_CLASS);
    return (): void => classList.remove(CORNER_BUTTONS_CLASS);
  }, [map]);
};

const zoomButtonClassName =
  'hover:bg-quiet focus-visible:focus-surface flex h-[44px] w-[44px] cursor-pointer items-center justify-center text-green-900';

/**
 * The buttons in the map's bottom right corner, above the scale and the swisstopo credit: finding
 * oneself, and on a desktop zooming, which a phone does with two fingers. A sheet that is open over
 * the map lifts them (`--sheet-height`, see `PeekSheet`), but not the scale. The compass above them
 * is MapLibre's, placed in `style-overrides.css`, which counts with the sizes used here.
 */
export const MapCornerButtons: React.FC<{ locate: () => void; locateState: LocateState }> = ({
  locate,
  locateState,
}) => {
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const map = useMap();
  useCompassAboveButtons();

  const isLocated = locateState === 'active' || locateState === 'far';
  let LocateIcon = LocateFixed;
  if (locateState === 'searching') LocateIcon = Loader2;
  if (locateState === 'denied' || locateState === 'unavailable') LocateIcon = LocateOff;

  return (
    <div className="absolute right-[16px] bottom-[max(var(--sheet-height,0px)+16px,44px)] z-40 flex flex-col gap-[12px] transition-[bottom] duration-200 ease-out">
      <button
        type="button"
        onClick={locate}
        aria-label={locateLabel[locale]}
        aria-pressed={isLocated}
        aria-busy={locateState === 'searching'}
        className={cn(
          'flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-full shadow-[0_2px_10px_rgba(0,0,0,0.15)] transition-colors',
          isLocated
            ? 'bg-conveniat-green focus-visible:focus-surface-filled text-white hover:bg-green-700'
            : 'hover:bg-quiet focus-visible:focus-surface bg-white text-green-900',
        )}
      >
        <LocateIcon
          className={cn('h-[20px] w-[20px]', locateState === 'searching' && 'animate-spin')}
          aria-hidden="true"
        />
      </button>
      <div className="divide-line hidden flex-col divide-y overflow-hidden rounded-[12px] bg-white shadow-[0_2px_10px_rgba(0,0,0,0.15)] xl:flex">
        <button
          type="button"
          onClick={() => map?.zoomIn()}
          aria-label={zoomInLabel[locale]}
          className={zoomButtonClassName}
        >
          <Plus className="h-[20px] w-[20px]" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => map?.zoomOut()}
          aria-label={zoomOutLabel[locale]}
          className={zoomButtonClassName}
        >
          <Minus className="h-[20px] w-[20px]" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
