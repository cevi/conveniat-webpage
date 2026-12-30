import { useMap } from '@/features/map/components/maplibre-renderer/map-context-provider';
import type { CampMapAnnotationPolygon } from '@/features/map/types/types';
import type { FoundIds } from '@/features/map/utils/found-places';
import { byFound, FAINT } from '@/features/map/utils/found-places';
import { addHouseImage, getHouseImageId } from '@/lib/camp-map/camp-map-images';
import {
  addCampLayer,
  QUARTIER_LABELS_LAYER_ID,
  whenStyleIsReady,
} from '@/lib/camp-map/camp-map-layers';
import { quartierMapLabel } from '@/lib/camp-map/quartier-areas';
import {
  QUARTIER_LABELS_SOURCE_ID,
  quartierLabelLayer,
  quartierLabelsOf,
  quartierNameColor,
} from '@/lib/camp-map/quartier-label-layer';
import { shortQuartierName } from '@/utils/quartier-names';
import type { GeoJSONSource } from 'maplibre-gl';
import { useEffect } from 'react';

/**
 * Names every Quartier on its area: the animal of its house and "Q5 Greif" under it.
 * @param areas the areas on the map
 * @param isBrief only "Q5", where the Quartiere are the ground behind the pins of a filter
 * @param foundIds fades the name of every other area
 */
export const useQuartierLabels = (
  areas: readonly CampMapAnnotationPolygon[],
  isBrief: boolean,
  foundIds?: FoundIds,
): void => {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    let cancelled = false;

    const labels = quartierLabelsOf(areas);

    const update = async (): Promise<void> => {
      await Promise.all(labels.map(({ house }) => addHouseImage(map, house)));
      if (cancelled) return;

      const data: GeoJSON.FeatureCollection<GeoJSON.Point> = {
        type: 'FeatureCollection',
        features: labels.map(({ id, quartier, house, position }) => ({
          type: 'Feature',
          properties: {
            id,
            // MapLibre draws no icon for an empty name
            house: isBrief ? '' : getHouseImageId(house),
            label: isBrief ? shortQuartierName(quartier) : quartierMapLabel(quartier, house),
            color: quartierNameColor(house),
          },
          geometry: { type: 'Point', coordinates: position },
        })),
      };
      const source = map.getSource<GeoJSONSource>(QUARTIER_LABELS_SOURCE_ID);
      if (source === undefined) {
        map.addSource(QUARTIER_LABELS_SOURCE_ID, { type: 'geojson', data });
        addCampLayer(map, quartierLabelLayer);
      } else {
        void source.setData(data);
      }
      const strength = byFound(foundIds, 1, FAINT);
      map.setPaintProperty(QUARTIER_LABELS_LAYER_ID, 'icon-opacity', strength);
      map.setPaintProperty(QUARTIER_LABELS_LAYER_ID, 'text-opacity', strength);
    };

    const stopWaiting = whenStyleIsReady(map, QUARTIER_LABELS_SOURCE_ID, () => {
      update().catch((error: unknown) => {
        // leaving the Karte removes the map while the badges are still decoding
        if (cancelled) return;
        console.error('Drawing the names of the Quartiere failed:', error);
      });
    });

    return (): void => {
      cancelled = true;
      stopWaiting();
    };
  }, [map, areas, isBrief, foundIds]);
};
