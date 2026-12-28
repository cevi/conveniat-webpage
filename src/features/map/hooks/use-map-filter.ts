'use client';

import type { CampMapAnnotationPoint, CampMapAnnotationPolygon } from '@/features/map/types/types';
import type { MapFilter, MapFilterId } from '@/features/map/utils/map-filters';
import { availableFiltersOf } from '@/features/map/utils/map-filters';
import { useLayoutEffect, useMemo, useState } from 'react';

/**
 * The one chosen filter of the map and the filters there are to choose from. The choice ends when
 * the page is left, like the search, see `useMapSearchTerm`, and when nothing is left for it to
 * find, like after the last favourite is taken away: its chip, the way out, is gone then too.
 */
export const useMapFilter = (
  annotations: readonly (CampMapAnnotationPoint | CampMapAnnotationPolygon)[],
  starredEntries: ReadonlySet<string>,
): {
  filters: MapFilter[];
  activeFilter: MapFilterId | undefined;
  setActiveFilter: (filterId: MapFilterId | undefined) => void;
} => {
  const [chosen, setChosen] = useState<MapFilterId | undefined>();
  useLayoutEffect(() => (): void => setChosen(undefined), []);

  const filters = useMemo(
    () => availableFiltersOf(annotations, starredEntries),
    [annotations, starredEntries],
  );
  const isAvailable = filters.some((filter) => filter.id === chosen);
  if (chosen !== undefined && !isAvailable) setChosen(undefined);

  return {
    filters,
    activeFilter: isAvailable ? chosen : undefined,
    setActiveFilter: setChosen,
  };
};
