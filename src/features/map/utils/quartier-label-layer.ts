import type { QuartierHouse } from '@/components/quartier/quartier-houses';
import type { CampMapAnnotationPolygon, MapQuartier } from '@/features/map/types/types';
import { QUARTIER_LABELS_LAYER_ID } from '@/features/map/utils/camp-map-layers';
import { getMarkerLabelColor } from '@/features/map/utils/marker-label-color';
import { centreOfArea, houseOfArea } from '@/features/map/utils/quartier-areas';
import type { ExpressionSpecification, LayerSpecification } from 'maplibre-gl';

/*
The layer of the names of the Quartiere, apart from the hook that puts it on a map: the server
draws the same layer for a picture of the camp map.
*/

export const QUARTIER_LABELS_SOURCE_ID = 'quartier-labels-source';

/** Dark enough for 4.5:1 on white, which the lighter house colours are not. */
const MAX_NAME_BRIGHTNESS = 100;

/** Under its animal, or in the middle of the area where the name stands alone. */
const withAnimal = <T>(under: T, alone: T): ExpressionSpecification => [
  'case',
  ['==', ['get', 'house'], ''],
  ['literal', alone],
  ['literal', under],
];

/** What is named on the areas: every Quartier with its house, in the middle of its area. */
export const quartierLabelsOf = (
  areas: readonly Pick<CampMapAnnotationPolygon, 'geometry' | 'quartier'>[],
): { quartier: MapQuartier; house: QuartierHouse; position: [number, number] }[] =>
  areas.flatMap(({ quartier, geometry }) => {
    const house = houseOfArea({ quartier });
    if (quartier === undefined || house === undefined || geometry.coordinates.length === 0) {
      return [];
    }
    return [{ quartier, house, position: centreOfArea(geometry.coordinates) }];
  });

/** The colour the name of a Quartier is written in. */
export const quartierNameColor = (house: QuartierHouse): string =>
  getMarkerLabelColor(house.color, MAX_NAME_BRIGHTNESS);

/** The names of the Quartiere on their areas. */
export const quartierLabelLayer: LayerSpecification = {
  id: QUARTIER_LABELS_LAYER_ID,
  type: 'symbol',
  source: QUARTIER_LABELS_SOURCE_ID,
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
};
