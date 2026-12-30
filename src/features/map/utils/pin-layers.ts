import {
  CLOSE_UP_PINS_LAYER_ID,
  FOUND_PINS_LAYER_ID,
  LANDMARK_LABELS_LAYER_ID,
  LANDMARK_PINS_LAYER_ID,
  OVERVIEW_PINS_LAYER_ID,
  SMOOTH_ICON_SIZE,
} from '@/lib/camp-map/camp-map-layers';
import type { PinTier } from '@/lib/camp-map/pin-tiers';
import type {
  ExpressionSpecification,
  FilterSpecification,
  LayerSpecification,
  SymbolLayerSpecification,
} from 'maplibre-gl';

/*
The layers of the pins, apart from the hook that puts them on a map: the server draws the same
layers for a picture of the camp map.
*/

export const POINTS_SOURCE_ID = 'annotation-points-source';

/** Zoom level from which small pins are drawn and the names of the regular ones appear. */
const CLOSE_UP_MIN_ZOOM = 15.5;

/** Zoom level from which the small pins have their name too: a WC speaks for itself until then. */
const MINOR_NAMES_MIN_ZOOM = 17;

/**
 * Zoom level from which the places at one spot stand side by side. Whole, because MapLibre
 * evaluates a filter once per tile.
 */
export const SPLIT_GROUPS_MIN_ZOOM = 17;

const TIER = ['get', 'tier'] satisfies ExpressionSpecification;
const LABEL = ['get', 'label'] satisfies ExpressionSpecification;

/** The `tier` of a pin the search found, which only {@link foundPinsLayer} draws. */
export const FOUND_TIER = 'found';

/** The pins of these tiers, without those another pin stands for until the map is close enough. */
const pinsOf = (...tiers: (PinTier | typeof FOUND_TIER)[]): FilterSpecification => [
  'all',
  ['in', TIER, ['literal', tiers]],
  ['any', ['!', ['get', 'isBehindAnother']], ['>=', ['zoom'], SPLIT_GROUPS_MIN_ZOOM]],
];

const landmarkFilter = pinsOf('emergency', 'landmark');
const closeUpFilter = pinsOf('regular', 'minor');
/** @param showAllZoomLevels draws the small pins on the overview as well */
export const overviewFilter = (showAllZoomLevels: boolean): FilterSpecification =>
  showAllZoomLevels ? closeUpFilter : pinsOf('regular');

const pinIcon: SymbolLayerSpecification['layout'] = {
  'icon-image': ['step', ['zoom'], ['get', 'groupBadge'], SPLIT_GROUPS_MIN_ZOOM, ['get', 'badge']],
  'icon-size': SMOOTH_ICON_SIZE,
  // the images have room around the pin for its shadow, which may overlap a neighbour
  'icon-padding': -5,
  'symbol-sort-key': ['get', 'rank'],
};
const text: SymbolLayerSpecification['layout'] = {
  'text-font': ['Frutiger Neue Medium'],
  'text-variable-anchor': ['left', 'right', 'bottom', 'top'],
  'text-justify': 'auto',
  'text-max-width': 9,
  'text-padding': 2,
  // a pin stays when there is no room for its name
  'text-optional': true,
  'symbol-sort-key': ['get', 'rank'],
};
const paint: SymbolLayerSpecification['paint'] = {
  'text-color': '#2F3B33',
  'text-halo-color': '#ffffff',
  'text-halo-width': 2,
};

/**
 * What the search found, above the faint pins of every other place: each one at every zoom level,
 * with its name wherever there is room.
 */
export const foundPinsLayer: LayerSpecification = {
  id: FOUND_PINS_LAYER_ID,
  type: 'symbol',
  source: POINTS_SOURCE_ID,
  filter: pinsOf(FOUND_TIER),
  layout: {
    ...pinIcon,
    ...text,
    'icon-overlap': 'always',
    'text-field': LABEL,
    'text-size': 13,
    'text-radial-offset': 1.45,
  },
  paint,
};

/**
 * The layers of the pins, from the bottom to the top.
 *
 * The Notfall and the landmarks are always there. The other pins and all names are placed by
 * MapLibre's collision detection in order of their rank: where two would overlap, the less
 * important one is left out, and zooming in makes room for it.
 * @param showAllZoomLevels draws every pin on the overview as well, even where two overlap
 */
export const pinLayers = (showAllZoomLevels: boolean): LayerSpecification[] => {
  const icon: SymbolLayerSpecification['layout'] = {
    ...pinIcon,
    'icon-overlap': showAllZoomLevels ? 'always' : 'never',
  };

  return [
    {
      id: OVERVIEW_PINS_LAYER_ID,
      type: 'symbol',
      source: POINTS_SOURCE_ID,
      maxzoom: CLOSE_UP_MIN_ZOOM,
      filter: overviewFilter(showAllZoomLevels),
      layout: icon,
    },
    {
      id: CLOSE_UP_PINS_LAYER_ID,
      type: 'symbol',
      source: POINTS_SOURCE_ID,
      minzoom: CLOSE_UP_MIN_ZOOM,
      filter: closeUpFilter,
      layout: {
        ...icon,
        ...text,
        'text-field': [
          'step',
          ['zoom'],
          ['case', ['==', TIER, 'minor'], '', LABEL],
          MINOR_NAMES_MIN_ZOOM,
          LABEL,
        ],
        'text-size': ['case', ['==', TIER, 'minor'], 11.5, 12.5],
        'text-radial-offset': 1.4,
      },
      paint,
    },
    {
      id: LANDMARK_LABELS_LAYER_ID,
      type: 'symbol',
      source: POINTS_SOURCE_ID,
      filter: landmarkFilter,
      layout: { ...text, 'text-field': LABEL, 'text-size': 13.5, 'text-radial-offset': 1.5 },
      paint,
    },
    {
      id: LANDMARK_PINS_LAYER_ID,
      type: 'symbol',
      source: POINTS_SOURCE_ID,
      filter: landmarkFilter,
      layout: {
        ...icon,
        'icon-overlap': 'always',
        // clear of the pin's own name, which is placed against it
        'icon-padding': -9,
        // these all stay, so the key only stacks them: the Notfall lies on top
        'symbol-sort-key': ['-', 0, ['get', 'rank']],
      },
    },
  ];
};
