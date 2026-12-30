import {
  AREA_FILL_LAYER_ID,
  AREA_LABELS_LAYER_ID,
  AREA_OUTLINE_LAYER_ID,
} from '@/lib/camp-map/camp-map-layers';
import { getMarkerLabelColor } from '@/lib/camp-map/marker-label-color';
import { areaColorOf, centreOfArea, houseOfArea, ringOfArea } from '@/lib/camp-map/quartier-areas';
import type { CampMapAnnotationPolygon } from '@/types/camp-map';
import type {
  ExpressionFilterSpecification,
  ExpressionSpecification,
  FilterSpecification,
  LayerSpecification,
} from 'maplibre-gl';

/*
The layers of the areas and their data, apart from the hook that puts them on a map: the server
draws the same layers for a picture of the camp map.
*/

export const AREAS_SOURCE_ID = 'all-polygons-source';
export const AREA_LABELS_SOURCE_ID = 'polygon-labels-source';

/** Lower keys are placed first, so they win when two names would collide. */
const LABEL_RANK: Record<CampMapAnnotationPolygon['importance'], number> = {
  high: 0,
  medium: 1,
  low: 2,
};

/** Shows the less important areas only once the map is zoomed in. */
const IMPORTANCE_FILTER: ExpressionFilterSpecification = [
  'any',
  ['==', ['get', 'importance'], 'high'],
  ['all', ['==', ['get', 'importance'], 'medium'], ['>=', ['zoom'], 14]],
  ['all', ['==', ['get', 'importance'], 'low'], ['>=', ['zoom'], 16]],
];

/**
 * How strong the areas are filled. A Quartier is drawn stronger than any other area, so a bright
 * one does not outshine it.
 * @param strength how much of it is left, 1 for all
 */
export const areaFillOpacity = (strength: number): ExpressionSpecification => [
  'case',
  ['get', 'isQuartier'],
  0.2 * strength,
  0.1 * strength,
];

/**
 * @param showAllZoomLevels draws the less important areas on the overview as well
 * @param shownIds these areas are on the overview whatever their importance
 */
export const areaFilter = (
  showAllZoomLevels: boolean,
  shownIds: ReadonlySet<string> = new Set(),
): FilterSpecification => {
  if (showAllZoomLevels) return true;
  if (shownIds.size === 0) return IMPORTANCE_FILTER;
  return ['any', ['in', ['get', 'id'], ['literal', [...shownIds]]], IMPORTANCE_FILTER];
};

type AreaToDraw = Pick<
  CampMapAnnotationPolygon,
  'id' | 'title' | 'color' | 'importance' | 'isInteractive' | 'geometry' | 'quartier'
>;

/** The outlines of the areas. */
export const buildAreaCollection = (
  annotations: readonly AreaToDraw[],
): GeoJSON.FeatureCollection<GeoJSON.Polygon> => ({
  type: 'FeatureCollection',
  features: annotations
    .filter((annotation) => annotation.geometry.coordinates.length > 0)
    .map((annotation) => {
      const color = areaColorOf(annotation);
      return {
        type: 'Feature',
        properties: {
          id: annotation.id,
          title: annotation.title,
          color,
          // the same hue, darkened where a thin line of it would be lost on the pale ground
          outlineColor: color === undefined ? undefined : getMarkerLabelColor(color),
          isInteractive: annotation.isInteractive,
          isQuartier: houseOfArea(annotation) !== undefined,
          importance: annotation.importance,
        },
        geometry: { type: 'Polygon', coordinates: ringOfArea(annotation.geometry.coordinates) },
      };
    }),
});

/** The names of the areas, without the Quartiere: those have their house, see `useQuartierLabels`. */
export const buildAreaLabelCollection = (
  annotations: readonly AreaToDraw[],
): GeoJSON.FeatureCollection<GeoJSON.Point> => ({
  type: 'FeatureCollection',
  features: annotations
    .filter(
      (annotation) =>
        annotation.geometry.coordinates.length > 0 &&
        annotation.title !== '' &&
        houseOfArea(annotation) === undefined,
    )
    .map((annotation) => ({
      type: 'Feature',
      properties: {
        id: annotation.id,
        title: annotation.title,
        importance: annotation.importance,
        rank: LABEL_RANK[annotation.importance],
      },
      geometry: { type: 'Point', coordinates: centreOfArea(annotation.geometry.coordinates) },
    })),
});

/**
 * The layers of the areas, from the bottom to the top.
 * @param showAllZoomLevels draws the less important areas on the overview as well
 * @param shownIds these areas are on the overview whatever their importance
 */
export const areaLayers = (
  showAllZoomLevels: boolean,
  shownIds?: ReadonlySet<string>,
): LayerSpecification[] => {
  const filter = areaFilter(showAllZoomLevels, shownIds);
  return [
    {
      id: AREA_FILL_LAYER_ID,
      type: 'fill',
      source: AREAS_SOURCE_ID,
      filter,
      paint: {
        'fill-color': ['get', 'color'],
        'fill-opacity': areaFillOpacity(1),
        'fill-antialias': false,
      },
    },
    {
      id: AREA_OUTLINE_LAYER_ID,
      type: 'line',
      source: AREAS_SOURCE_ID,
      filter,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': ['get', 'outlineColor'], 'line-width': 1 },
    },
    {
      id: AREA_LABELS_LAYER_ID,
      type: 'symbol',
      source: AREA_LABELS_SOURCE_ID,
      filter,
      layout: {
        'text-field': ['get', 'title'],
        'text-font': ['Frutiger Neue Condensed Medium'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 14, 12, 17, 15],
        'text-max-width': 8,
        'text-padding': 3,
        'symbol-sort-key': ['get', 'rank'],
      },
      paint: { 'text-color': '#2F3B33', 'text-halo-color': '#ffffff', 'text-halo-width': 1.8 },
    },
  ];
};
