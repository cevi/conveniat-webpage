'use client';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import type { SheetSnap } from '@/components/ui/peek-sheet';
import { SHEET_PEEK_ATTRIBUTE } from '@/components/ui/peek-sheet';
import { ShowWayButton, ShowWayStatus } from '@/features/map/components/map-annotations/show-way';
import { SELECTED_MARKER_COLOR } from '@/features/map/components/maplibre-renderer/dynamic-lucid-icon-renderer';
import { useMap } from '@/features/map/components/maplibre-renderer/map-context-provider';
import { clearPositionFromUrl } from '@/features/map/hooks/use-linked-position';
import { useShowWay } from '@/features/map/hooks/use-show-way';
import { LINKED_SPOT_ZOOM, useSpotInSight, useSpotPin } from '@/features/map/hooks/use-spot-on-map';
import type { CampMapAnnotationPoint, CampMapAnnotationPolygon } from '@/features/map/types/types';
import {
  ANNOTATION_DRAWER_ATTRIBUTE,
  BELOW_MAP_SEARCH,
} from '@/features/map/utils/annotation-focus';
import { findNearestAnnotation } from '@/features/map/utils/nearest-annotation';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import type React from 'react';
import { useMemo, useState } from 'react';
import { flushSync } from 'react-dom';

const labels = {
  title: { de: 'Geteilter Standort', en: 'Shared location', fr: 'Position partagée' },
  near: { de: 'Bei {{place}}', en: 'Near {{place}}', fr: 'Près de {{place}}' },
} satisfies Record<string, StaticTranslationString>;

interface LinkedPositionProperties {
  position: [number, number] | undefined;
  annotationPoints: readonly CampMapAnnotationPoint[];
  annotationPolygons: readonly CampMapAnnotationPolygon[];
  /** where "Weg anzeigen" stays when the user is far away */
  campCenter: [number, number];
}

/** What the map knows of the position: the place it is at, its coordinates and the way there. */
const PositionDetails: React.FC<
  LinkedPositionProperties & { position: [number, number]; locale: Locale; onShowWay: () => void }
> = ({ position, annotationPoints, annotationPolygons, campCenter, locale, onShowWay }) => {
  const { showWay, state } = useShowWay(position, campCenter);
  const place = findNearestAnnotation(position, annotationPoints, annotationPolygons);
  const [longitude, latitude] = position;
  return (
    <div {...{ [SHEET_PEEK_ATTRIBUTE]: '' }} className="pb-4">
      {place !== undefined && (
        <p className="text-[15px] text-green-900">
          {labels.near[locale].replace('{{place}}', () => place.title)}
        </p>
      )}
      <p className="text-[13.5px] text-green-700 tabular-nums select-text">
        {latitude.toFixed(5)}, {longitude.toFixed(5)}
      </p>
      <div className="mt-3">
        <ShowWayButton
          state={state}
          locale={locale}
          onClick={() => {
            onShowWay();
            showWay();
          }}
        />
      </div>
      <ShowWayStatus state={state} locale={locale} />
    </div>
  );
};

/**
 * A position that is no place of its own, like the location of an alarm in a chat: a pin on the
 * camp map, with its sheet beside the map like the details of a place.
 */
export const LinkedPosition: React.FC<LinkedPositionProperties> = (properties) => {
  const { position } = properties;
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const map = useMap();
  const [snap, setSnap] = useState<SheetSnap>('peek');
  const spot = useMemo(
    () =>
      position === undefined ? undefined : { coordinates: position, minZoom: LINKED_SPOT_ZOOM },
    [position],
  );
  useSpotPin(map, position, SELECTED_MARKER_COLOR);
  useSpotInSight(map, spot);

  return (
    <BottomSheet
      modal={false}
      open={position !== undefined}
      onOpenChange={(open) => {
        if (!open) clearPositionFromUrl();
      }}
      title={labels.title[locale]}
      snap={snap}
      onSnapChange={setSnap}
      contentKey={position?.join('/') ?? ''}
      areaAttribute={ANNOTATION_DRAWER_ATTRIBUTE}
      dockedTop={BELOW_MAP_SEARCH}
    >
      {position !== undefined && (
        <PositionDetails
          {...properties}
          key={position.join('/')}
          position={position}
          locale={locale}
          // at once: the map is fitted beside the sheet as it measures it next
          onShowWay={() => flushSync(() => setSnap('peek'))}
        />
      )}
    </BottomSheet>
  );
};
