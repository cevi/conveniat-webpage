import type { LayerSpecification, Map as MapLibreMap } from 'maplibre-gl';

export const AREA_FILL_LAYER_ID = 'all-polygons-fill-layer';
export const AREA_OUTLINE_LAYER_ID = 'all-polygons-outline-layer';
export const HOME_CASING_LAYER_ID = 'home-quartier-casing-layer';
export const HOME_OUTLINE_LAYER_ID = 'home-quartier-outline-layer';
export const SELECTED_AREA_CASING_LAYER_ID = 'selected-polygon-casing-layer';
export const SELECTED_AREA_OUTLINE_LAYER_ID = 'selected-polygon-outline-layer';
export const AREA_LABELS_LAYER_ID = 'polygon-labels-layer';
export const OVERVIEW_PINS_LAYER_ID = 'annotation-points-overview-layer';
export const CLOSE_UP_PINS_LAYER_ID = 'annotation-points-close-up-layer';
export const LANDMARK_LABELS_LAYER_ID = 'annotation-points-landmark-labels-layer';
export const QUARTIER_LABELS_LAYER_ID = 'quartier-labels-layer';
export const HOME_NAME_LAYER_ID = 'home-quartier-name-layer';
export const HOME_LABEL_LAYER_ID = 'home-quartier-label-layer';
export const LANDMARK_PINS_LAYER_ID = 'annotation-points-landmark-layer';
export const FOUND_PINS_LAYER_ID = 'annotation-points-found-layer';

/**
 * The `icon-size` of the pins and the sign. At exactly 1 MapLibre draws an icon without smoothing,
 * which leaves a round one with a jagged edge wherever it does not sit on whole pixels.
 */
export const SMOOTH_ICON_SIZE = 1.001;

/**
 * What the app draws on the camp map, from the bottom to the top. MapLibre places names and pins
 * from the top down, so a layer further down this list also wins the room it needs.
 */
export const CAMP_LAYER_ORDER: readonly string[] = [
  AREA_FILL_LAYER_ID,
  AREA_OUTLINE_LAYER_ID,
  HOME_CASING_LAYER_ID,
  HOME_OUTLINE_LAYER_ID,
  SELECTED_AREA_CASING_LAYER_ID,
  SELECTED_AREA_OUTLINE_LAYER_ID,
  AREA_LABELS_LAYER_ID,
  OVERVIEW_PINS_LAYER_ID,
  CLOSE_UP_PINS_LAYER_ID,
  LANDMARK_LABELS_LAYER_ID,
  QUARTIER_LABELS_LAYER_ID,
  HOME_NAME_LAYER_ID,
  HOME_LABEL_LAYER_ID,
  LANDMARK_PINS_LAYER_ID,
  FOUND_PINS_LAYER_ID,
];

/** The layers a place can be opened from by tapping its pin or its name. */
export const PIN_LAYER_IDS: readonly string[] = [
  OVERVIEW_PINS_LAYER_ID,
  CLOSE_UP_PINS_LAYER_ID,
  LANDMARK_LABELS_LAYER_ID,
  LANDMARK_PINS_LAYER_ID,
  FOUND_PINS_LAYER_ID,
];

/**
 * Adds a layer at its place in {@link CAMP_LAYER_ORDER}, whichever of the others are there
 * already: the hooks that draw them wait for different images, so they finish in any order.
 */
export const addCampLayer = (map: MapLibreMap, layer: LayerSpecification): void => {
  if (map.getLayer(layer.id) !== undefined) return;
  const above = CAMP_LAYER_ORDER.slice(CAMP_LAYER_ORDER.indexOf(layer.id) + 1);
  map.addLayer(
    layer,
    above.find((id) => map.getLayer(id) !== undefined),
  );
};

/**
 * Runs `draw` once the style takes sources and layers. `isStyleLoaded` is false while tiles are
 * still loading, long after `load` has fired, so a map that is not ready yet is waited for until
 * it next settles. Once `sourceId` is on the map there is nothing to wait for: its data can be
 * replaced at any time.
 * @returns stops waiting
 */
export const whenStyleIsReady = (
  map: MapLibreMap,
  sourceId: string,
  draw: () => void,
): (() => void) => {
  if (map.getSource(sourceId) !== undefined || map.isStyleLoaded() === true) {
    draw();
    return (): void => {};
  }
  map.once('idle', draw);
  return (): void => {
    map.off('idle', draw);
  };
};
