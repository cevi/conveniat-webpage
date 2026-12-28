'use client';

import { MapPreviewCard } from '@/components/map/map-preview-card';
import { replaceMapLinks } from '@/features/chat/components/chat-view/message/utils/map-links';
import { useTRPC, type RouterOutputs } from '@/trpc/client';
import type { Locale } from '@/types/types';
import type React from 'react';

import { useQuery } from '@tanstack/react-query';

type MapAnnotations = RouterOutputs['map']['getMapAnnotations'];
type CampMapAnnotation =
  | MapAnnotations['campMapAnnotationPoints'][number]
  | MapAnnotations['campMapAnnotationPolygons'][number];

const isCoordinate = (value: unknown): value is [number, number] =>
  Array.isArray(value) && typeof value[0] === 'number' && typeof value[1] === 'number';

/** A marker's one coordinate or an area's outline; empty when an editor has not placed it yet. */
const coordinatesOf = (annotation: {
  geometry?: { coordinates?: unknown };
}): [number, number][] => {
  const coordinates = annotation.geometry?.coordinates;
  if (isCoordinate(coordinates)) return [coordinates];
  return Array.isArray(coordinates) ? coordinates.filter((entry) => isCoordinate(entry)) : [];
};

interface MapLinkContentProperties {
  /** The text of the message, which links to at least one place. */
  text: string;
  locationIds: string[];
  locale: Locale;
  renderText: (text: string) => React.ReactNode;
}

/**
 * A text that links to places on the camp map, with a card for each of them above it. A place
 * that is not known, because it was deleted or the places are not loaded, stays the link it is.
 */
export const MapLinkContent: React.FC<MapLinkContentProperties> = ({
  text,
  locationIds,
  locale,
  renderText,
}) => {
  const trpc = useTRPC();
  // The copy on the device answers, online and offline. A chat is no reason to refresh the
  // places: the Karte does that, and the card leads there.
  const { data } = useQuery(
    trpc.map.getMapAnnotations.queryOptions(
      { locale },
      { staleTime: Infinity, refetchInterval: false, refetchOnWindowFocus: false },
    ),
  );

  // the persisted query cache may hold anything an older version stored under this key
  const annotations: CampMapAnnotation[] = [
    ...(Array.isArray(data?.campMapAnnotationPoints) ? data.campMapAnnotationPoints : []),
    ...(Array.isArray(data?.campMapAnnotationPolygons) ? data.campMapAnnotationPolygons : []),
  ];
  const places = locationIds.flatMap((locationId) => {
    const annotation = annotations.find(({ id }) => id === locationId);
    if (annotation === undefined) return [];
    const coordinates = coordinatesOf(annotation);
    return coordinates.length === 0 ? [] : [{ annotation, coordinates }];
  });

  if (places.length === 0) return <>{renderText(text)}</>;

  const titles = new Map(places.map(({ annotation }) => [annotation.id, annotation.title]));

  return (
    <>
      {/* reaches into the bubble's padding, so that the bubble frames the card with a thin edge */}
      <div
        className="-mx-2.5 mb-2 flex w-[300px] max-w-[calc(100%+1.25rem)] flex-col gap-1 first:-mt-1"
        // the bubble would otherwise toggle its time
        onClick={(event) => event.stopPropagation()}
      >
        {places.map(({ annotation, coordinates }) => (
          <MapPreviewCard
            key={annotation.id}
            title={annotation.title}
            pinLabel={annotation.title}
            href={`/app/map?locationId=${annotation.id}`}
            coordinates={coordinates}
            quartier={annotation.quartier}
            locale={locale}
          />
        ))}
      </div>
      {renderText(replaceMapLinks(text, titles))}
    </>
  );
};
