'use client';

import { useMap } from '@/features/map/components/maplibre-renderer/map-context-provider';
import { measureObstruction } from '@/features/map/hooks/use-fly-to-annotation';
import type { CampMapAnnotationPoint, CampMapAnnotationPolygon } from '@/features/map/types/types';
import { LngLatBounds } from 'maplibre-gl';
import { useEffect, useRef } from 'react';

/** waits for a pause in typing, so the map does not jump with every letter */
const SETTLE_MS = 350;
/** a single place is shown close enough to read its name, no closer */
const MAX_ZOOM = 17;
/** the scale and the swisstopo credit cover the bottom of the map */
const PADDING = { bottom: 48, left: 40, right: 40 };
/** the search and the chips cover the top of the map, and a filter adds its count below them */
const PADDING_TOP = 120;
const PADDING_TOP_WITH_COUNT = 160;

const NOTHING_FITTED = { term: '', filterId: undefined };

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
  const fitted = useRef<{ term: string; filterId: string | undefined }>(NOTHING_FITTED);

  useEffect(() => {
    const term = searchTerm.trim();
    if (term === '' && filterId === undefined) {
      fitted.current = NOTHING_FITTED;
      return;
    }
    const isNewFilter = filterId !== fitted.current.filterId;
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
      const { left, bottom } = measureObstruction(map);
      const reduceMotion = globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
      map.fitBounds(bounds, {
        padding: {
          ...PADDING,
          left: PADDING.left + left,
          // MapLibre does not move at all when the padding leaves no room
          bottom: PADDING.bottom + Math.min(bottom, map.getContainer().clientHeight / 3),
          top: filterId === undefined ? PADDING_TOP : PADDING_TOP_WITH_COUNT,
        },
        maxZoom: MAX_ZOOM,
        // MapLibre turns the map north without it, away from how the camp map lies
        bearing: map.getBearing(),
        duration: reduceMotion ? 0 : 400,
      });
    };
    // a tap on a filter is a finished choice, a letter may be followed by the next
    const timer = setTimeout(move, isNewFilter ? 0 : SETTLE_MS);
    return (): void => clearTimeout(timer);
  }, [map, searchTerm, filterId, results]);
};
