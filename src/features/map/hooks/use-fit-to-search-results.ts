'use client';

import { useMap } from '@/features/map/components/maplibre-renderer/map-context-provider';
import { measureObstruction } from '@/features/map/hooks/use-fly-to-annotation';
import type { CampMapAnnotationPoint, CampMapAnnotationPolygon } from '@/features/map/types/types';
import { LngLatBounds } from 'maplibre-gl';
import { useEffect, useRef } from 'react';

/** a single place is shown close enough to read its name, no closer */
const MAX_ZOOM = 17;
/** the scale and the swisstopo credit cover the bottom of the map */
const PADDING = { top: 12, bottom: 48, left: 40, right: 40 };
/** where the search leaves the top free, as on a desktop */
const PADDING_TOP_FREE = 40;

/** every corner of a place: a polygon's outline, a point's position */
const cornersOf = (
  annotation: CampMapAnnotationPoint | CampMapAnnotationPolygon,
): [number, number][] => {
  if (!('coordinates' in annotation.geometry)) return [];
  const { coordinates } = annotation.geometry as { coordinates: unknown };
  if (!Array.isArray(coordinates) || coordinates.length === 0) return [];
  if (typeof coordinates[0] === 'number') return [coordinates as [number, number]];
  return coordinates as [number, number][];
};

/**
 * Moves the map to what a search or a filter found: the place itself when there is one, all of
 * them when there are several. A match left off-screen would look as if nothing had happened.
 * @param searchTerm the search whose places the map was asked to show, empty while it is typed
 */
export const useFitToSearchResults = (
  searchTerm: string,
  results: readonly (CampMapAnnotationPoint | CampMapAnnotationPolygon)[],
  filterId?: string,
): void => {
  const map = useMap();
  // The map moves when the search or the filter changes, not whenever this effect runs again: the
  // results are refreshed in the background, and a page shown again runs its effects anew. Either
  // would move the map back to the search while the user looks at something else.
  const fitted = useRef<{ term: string; filterId: string | undefined }>({
    term: '',
    filterId: undefined,
  });

  useEffect(() => {
    const term = searchTerm.trim();
    const isNewFilter = filterId !== fitted.current.filterId;
    // nothing new to show, and the map stays where the user is
    if (term === '' && (filterId === undefined || !isNewFilter)) {
      fitted.current = { term, filterId };
      return;
    }
    if (map === undefined || (term === fitted.current.term && !isNewFilter)) return;
    const coordinates = results.flatMap((annotation) => cornersOf(annotation));
    const [first] = coordinates;
    if (first === undefined) return;

    const move = (): void => {
      fitted.current = { term, filterId };
      const bounds = coordinates.reduce(
        (sum, point) => sum.extend(point),
        new LngLatBounds(first, first),
      );
      // a place that is part of what was found stays open, beside the map or over its lower part
      const { left, bottom, top } = measureObstruction(map);
      const reduceMotion = globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
      map.fitBounds(bounds, {
        padding: {
          ...PADDING,
          left: PADDING.left + left,
          // MapLibre does not move at all when the padding leaves no room
          bottom: PADDING.bottom + Math.min(bottom, map.getContainer().clientHeight / 3),
          top: top === undefined ? PADDING_TOP_FREE : PADDING.top + top,
        },
        maxZoom: MAX_ZOOM,
        // MapLibre turns the map north without it, away from how the camp map lies
        bearing: map.getBearing(),
        duration: reduceMotion ? 0 : 400,
      });
    };
    // once the page is drawn: the place that was open may have just closed
    const timer = setTimeout(move, 0);
    return (): void => clearTimeout(timer);
  }, [map, searchTerm, filterId, results]);
};
