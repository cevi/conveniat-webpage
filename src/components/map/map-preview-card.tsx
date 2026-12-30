'use client';

import { SafeErrorBoundary } from '@/components/error-boundary/safe-error-boundary';
import { MapUnavailableFallback } from '@/components/map/map-unavailable-fallback';
import { PlaceName } from '@/components/map/place-name';
import { QuartierDot } from '@/components/quartier/quartier-badge';
import { useIsOnScreen } from '@/hooks/use-is-on-screen';
import type { Locale, StaticTranslationString } from '@/types/types';
import type { QuartierLabel } from '@/utils/quartier-names';
import { cn } from '@/utils/tailwindcss-override';
import { ChevronRight } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import type React from 'react';
import { useCallback, useRef, useState } from 'react';

/** What a link to a place on the Karte offers. */
export const openOnMapText: StaticTranslationString = {
  de: 'Auf der Karte öffnen',
  en: 'Open on map',
  fr: 'Ouvrir sur la carte',
};

/** The ink of the selected place on the Karte, which no other place uses. */
const PIN_COLOR = '#26302A';

const LazyMapPreviewCanvas = dynamic(() => import('@/components/map/map-preview-canvas'), {
  ssr: false,
});

/** The dropped pin of the Karte, its tip on the middle of the strip, which is where the place is. */
const CenterPin: React.FC<{ label?: string | undefined }> = ({ label }) => (
  <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-full">
    <svg
      width="34"
      height="45"
      viewBox="-2 -2 28 36"
      style={{ filter: 'drop-shadow(0 2px 4px rgb(0 0 0 / 0.4))' }}
    >
      <path
        d="M12 0C5.373 0 0 5.373 0 12c0 8.4 10.5 18.7 11.4 19.6a.85.85 0 0 0 1.2 0C13.5 30.7 24 20.4 24 12 24 5.373 18.627 0 12 0Z"
        fill={PIN_COLOR}
        stroke="white"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="11.5" r="4.2" fill="white" />
    </svg>
    {label !== undefined && (
      <PlaceName color={PIN_COLOR} className="absolute top-[10px] left-[38px]">
        {label}
      </PlaceName>
    )}
  </div>
);

interface MapPreviewCardProperties {
  title: string;
  /** Where a tap leads. */
  href: string;
  /** `[longitude, latitude]`: one for a point, several for the outline of an area. */
  coordinates: [number, number][];
  locale: Locale;
  /** Its id on the Karte, so the map does not show it among the places around it as well. */
  placeId?: string | undefined;
  /** The name on the map, next to the pin or to the area. */
  pinLabel?: string | undefined;
  /** The Quartier the place belongs to, shown as its dot. */
  quartier?: QuartierLabel | undefined;
  /** What the row below the map says, in place of the title and the way to the Karte. */
  children?: React.ReactNode;
  /** Shown in place of the whole card when this device cannot draw a map. */
  unavailableFallback?: React.ReactNode;
  className?: string | undefined;
}

/**
 * One place as a small picture of the camp map with the places around it, with its name and the way
 * to it below, or with what happens there as `children`.
 *
 * It is made for lists that hold many of them: the map exists only while the card is on the
 * screen, so a chat full of places never holds more WebGL contexts than fit on it.
 */
export const MapPreviewCard: React.FC<MapPreviewCardProperties> = ({
  title,
  href,
  coordinates,
  locale,
  placeId,
  pinLabel,
  quartier,
  children,
  unavailableFallback,
  className,
}) => {
  const strip = useRef<HTMLDivElement>(null);
  const isOnScreen = useIsOnScreen(strip);
  const [isUnavailable, setIsUnavailable] = useState(false);
  const isArea = coordinates.length > 1;
  const markUnavailable = useCallback((): void => setIsUnavailable(true), []);

  const renderCard = (map: React.ReactNode): React.JSX.Element => (
    <Link
      href={href}
      draggable={false}
      className={cn(
        'group border-line block w-full overflow-hidden rounded-[14px] border bg-white text-left outline-none',
        className,
      )}
    >
      <div ref={strip} className="bg-quiet relative h-[144px] w-full overflow-hidden">
        {map}
      </div>
      <div className="border-line group-hover:bg-quiet group-focus-visible:focus-surface flex min-h-14 items-center gap-2 border-t bg-white px-3.5 py-2.5 transition-colors">
        {children ?? (
          <div className="min-w-0 flex-1">
            <p className="font-heading text-heading truncate text-[15px] leading-5 font-bold">
              {title}
            </p>
            <p className="text-conveniat-green text-[13px] leading-[18px] font-semibold underline">
              {openOnMapText[locale]}
            </p>
          </div>
        )}
        {quartier !== undefined && <QuartierDot quartier={quartier} size="md" />}
        <ChevronRight className="h-5 w-5 shrink-0 text-green-500" aria-hidden="true" />
      </div>
    </Link>
  );

  const fallback = unavailableFallback ?? renderCard(<MapUnavailableFallback />);
  if (isUnavailable) return <>{fallback}</>;

  return (
    <SafeErrorBoundary fallback={<>{fallback}</>}>
      {renderCard(
        <div aria-hidden="true" className="pointer-events-none h-full w-full">
          {isOnScreen && (
            <LazyMapPreviewCanvas
              coordinates={coordinates}
              color={PIN_COLOR}
              locale={locale}
              placeId={placeId}
              name={pinLabel}
              onUnavailable={markUnavailable}
            />
          )}
          {/* an area is marked by its outline: a pin would cover what is around it */}
          {!isArea && <CenterPin label={pinLabel} />}
          <span className="absolute right-1.5 bottom-1.5 rounded bg-white/85 px-1.5 py-0.5 text-[11px] leading-none text-green-700">
            © swisstopo
          </span>
        </div>,
      )}
    </SafeErrorBoundary>
  );
};
