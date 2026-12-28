import { useMap } from '@/features/map/components/maplibre-renderer/map-context-provider';
import type { CampMapAnnotationPolygon } from '@/features/map/types/types';
import { addHouseImage, getHouseImageId } from '@/features/map/utils/camp-map-images';
import {
  addCampLayer,
  QUARTIER_LABELS_LAYER_ID,
  whenStyleIsReady,
} from '@/features/map/utils/camp-map-layers';
import { getMarkerLabelColor } from '@/features/map/utils/marker-label-color';
import { centreOfArea, houseOfArea, quartierMapLabel } from '@/features/map/utils/quartier-areas';
import { shortQuartierName } from '@/utils/quartier-names';
import type { ExpressionSpecification, GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import { useEffect } from 'react';

const SOURCE_ID = 'quartier-labels-source';

/** Dark enough for 4.5:1 on white, which the lighter house colours are not. */
const MAX_NAME_BRIGHTNESS = 100;

/** Under its animal, or in the middle of the area where the name stands alone. */
const withAnimal = <T>(under: T, alone: T): ExpressionSpecification => [
  'case',
  ['==', ['get', 'house'], ''],
  ['literal', alone],
  ['literal', under],
];

const addLabelLayer = (map: MapLibreMap): void =>
  addCampLayer(map, {
    id: QUARTIER_LABELS_LAYER_ID,
    type: 'symbol',
    source: SOURCE_ID,
    layout: {
      'icon-image': ['get', 'house'],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 14, 0.75, 14.5, 1],
      'icon-offset': [0, -7],
      'icon-padding': 0,
      // further out the Quartiere are too small for all their badges
      'icon-overlap': ['step', ['zoom'], 'never', 14, 'always'],
      'text-field': ['get', 'label'],
      'text-font': ['Frutiger Neue Condensed Medium'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 14, 11, 16, 14],
      'text-anchor': withAnimal('top', 'center'),
      'text-offset': withAnimal([0, 0.62], [0, 0]),
      'text-max-width': 20,
      'text-padding': 0,
      // on a turned map the names of neighbours would run into each other; the animal stays
      'text-optional': true,
    },
    paint: {
      'text-color': ['get', 'color'],
      'text-halo-color': '#ffffff',
      'text-halo-width': 1.8,
    },
  });

/**
 * Names every Quartier on its area: the animal of its house and "Q5 Greif" under it.
 * @param areas the areas on the map
 * @param isBrief only "Q5", where the Quartiere are the ground behind the pins of a filter
 */
export const useQuartierLabels = (
  areas: readonly CampMapAnnotationPolygon[],
  isBrief: boolean,
): void => {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    let cancelled = false;

    const labels = areas.flatMap(({ quartier, geometry }) => {
      const house = houseOfArea({ quartier });
      if (quartier === undefined || house === undefined || geometry.coordinates.length === 0) {
        return [];
      }
      return [{ quartier, house, position: centreOfArea(geometry.coordinates) }];
    });

    const update = async (): Promise<void> => {
      await Promise.all(labels.map(({ house }) => addHouseImage(map, house)));
      if (cancelled) return;

      const data: GeoJSON.FeatureCollection<GeoJSON.Point> = {
        type: 'FeatureCollection',
        features: labels.map(({ quartier, house, position }) => ({
          type: 'Feature',
          properties: {
            // MapLibre draws no icon for an empty name
            house: isBrief ? '' : getHouseImageId(house),
            label: isBrief ? shortQuartierName(quartier) : quartierMapLabel(quartier, house),
            color: getMarkerLabelColor(house.color, MAX_NAME_BRIGHTNESS),
          },
          geometry: { type: 'Point', coordinates: position },
        })),
      };
      const source = map.getSource<GeoJSONSource>(SOURCE_ID);
      if (source === undefined) {
        map.addSource(SOURCE_ID, { type: 'geojson', data });
        addLabelLayer(map);
      } else {
        void source.setData(data);
      }
    };

    const stopWaiting = whenStyleIsReady(map, SOURCE_ID, () => {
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
  }, [map, areas, isBrief]);
};
