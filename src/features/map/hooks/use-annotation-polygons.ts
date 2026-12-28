import { SELECTED_MARKER_COLOR } from '@/features/map/components/maplibre-renderer/dynamic-lucid-icon-renderer';
import { useMap } from '@/features/map/components/maplibre-renderer/map-context-provider';
import type { CampMapAnnotationPoint, CampMapAnnotationPolygon } from '@/features/map/types/types';
import {
  addCampLayer,
  AREA_FILL_LAYER_ID,
  AREA_LABELS_LAYER_ID,
  AREA_OUTLINE_LAYER_ID,
  PIN_LAYER_IDS,
  SELECTED_AREA_CASING_LAYER_ID,
  SELECTED_AREA_OUTLINE_LAYER_ID,
  whenStyleIsReady,
} from '@/features/map/utils/camp-map-layers';
import { getMarkerLabelColor } from '@/features/map/utils/marker-label-color';
import {
  areaColorOf,
  centreOfArea,
  houseOfArea,
  ringOfArea,
} from '@/features/map/utils/quartier-areas';
import type {
  ExpressionSpecification,
  FilterSpecification,
  GeoJSONSource,
  Map as MapLibreMap,
  MapGeoJSONFeature,
  MapMouseEvent,
} from 'maplibre-gl';
import { useEffect, useState } from 'react';

interface ClickedFeaturesState {
  polygons: CampMapAnnotationPolygon[];
  currentIndex: number;
}

const AREAS_SOURCE_ID = 'all-polygons-source';
const AREA_LABELS_SOURCE_ID = 'polygon-labels-source';
const SELECTED_AREA_SOURCE_ID = 'selected-polygon-source';

/** Lower keys are placed first, so they win when two names would collide. */
const LABEL_RANK: Record<CampMapAnnotationPolygon['importance'], number> = {
  high: 0,
  medium: 1,
  low: 2,
};

/** Shows the less important areas only once the map is zoomed in. */
const IMPORTANCE_FILTER: FilterSpecification = [
  'any',
  ['==', ['get', 'importance'], 'high'],
  ['all', ['==', ['get', 'importance'], 'medium'], ['>=', ['zoom'], 14]],
  ['all', ['==', ['get', 'importance'], 'low'], ['>=', ['zoom'], 16]],
];

/** How much of their strength the areas keep as the ground behind the pins of a filter. */
const DIMMED = 0.45;

/** A Quartier is drawn stronger than any other area, so a bright one does not outshine it. */
const fillOpacity = (dimAreas: boolean): ExpressionSpecification => {
  const strength = dimAreas ? DIMMED : 1;
  return ['case', ['get', 'isQuartier'], 0.2 * strength, 0.1 * strength];
};

const applyStrength = (map: MapLibreMap, dimAreas: boolean): void => {
  map.setPaintProperty(AREA_FILL_LAYER_ID, 'fill-opacity', fillOpacity(dimAreas));
  map.setPaintProperty(AREA_OUTLINE_LAYER_ID, 'line-opacity', dimAreas ? DIMMED : 1);
  // the names of the areas would only be in the way of what was looked for
  map.setPaintProperty(AREA_LABELS_LAYER_ID, 'text-opacity', dimAreas ? 0 : 1);
};

const areaFilter = (showAllZoomLevels: boolean): FilterSpecification =>
  showAllZoomLevels ? true : IMPORTANCE_FILTER;

const buildAreaCollection = (
  annotations: readonly CampMapAnnotationPolygon[],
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
const buildLabelCollection = (
  annotations: readonly CampMapAnnotationPolygon[],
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
        title: annotation.title,
        importance: annotation.importance,
        rank: LABEL_RANK[annotation.importance],
      },
      geometry: { type: 'Point', coordinates: centreOfArea(annotation.geometry.coordinates) },
    })),
});

export interface AreaOptions {
  /** draws the less important areas on the overview as well, for a map that shows only what was looked for */
  showAllZoomLevels?: boolean;
  /** fades the areas to the ground behind the pins a filter found */
  dimAreas?: boolean;
}

export const useAnnotationPolygons = (
  annotations: CampMapAnnotationPolygon[],
  currentAnnotation: CampMapAnnotationPoint | CampMapAnnotationPolygon | undefined,
  setCurrentAnnotation: (
    annotation: CampMapAnnotationPoint | CampMapAnnotationPolygon | undefined,
  ) => void,
  { showAllZoomLevels = false, dimAreas = false }: AreaOptions = {},
): void => {
  const map = useMap();

  const [clickedPolygonState, setClickedPolygonState] = useState<
    ClickedFeaturesState | undefined
  >();

  // The areas and their names. The layers stay when the annotations change or the page is hidden:
  // only their data is replaced, and removing the map removes them.
  useEffect(() => {
    if (!map) return;

    return whenStyleIsReady(map, AREAS_SOURCE_ID, () => {
      const areas = buildAreaCollection(annotations);
      const labels = buildLabelCollection(annotations);
      const filter = areaFilter(showAllZoomLevels);

      const source = map.getSource<GeoJSONSource>(AREAS_SOURCE_ID);
      if (source !== undefined) {
        // setData's promise never rejects: failures surface as `error` events on the map
        void source.setData(areas);
        void map.getSource<GeoJSONSource>(AREA_LABELS_SOURCE_ID)?.setData(labels);
        for (const id of [AREA_FILL_LAYER_ID, AREA_OUTLINE_LAYER_ID, AREA_LABELS_LAYER_ID]) {
          map.setFilter(id, filter);
        }
        applyStrength(map, dimAreas);
        return;
      }

      map.addSource(AREAS_SOURCE_ID, { type: 'geojson', data: areas });
      map.addSource(AREA_LABELS_SOURCE_ID, { type: 'geojson', data: labels });
      addCampLayer(map, {
        id: AREA_FILL_LAYER_ID,
        type: 'fill',
        source: AREAS_SOURCE_ID,
        filter,
        paint: { 'fill-color': ['get', 'color'], 'fill-antialias': false },
      });
      addCampLayer(map, {
        id: AREA_OUTLINE_LAYER_ID,
        type: 'line',
        source: AREAS_SOURCE_ID,
        filter,
        layout: { 'line-join': 'round' },
        paint: { 'line-color': ['get', 'outlineColor'], 'line-width': 1 },
      });
      addCampLayer(map, {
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
      });
      applyStrength(map, dimAreas);
    });
  }, [map, annotations, showAllZoomLevels, dimAreas]);

  // The outline of the selected area
  useEffect(() => {
    if (!map) return;

    return whenStyleIsReady(map, SELECTED_AREA_SOURCE_ID, () => {
      const selected = annotations.find((annotation) => annotation.id === currentAnnotation?.id);
      const data = buildAreaCollection(selected === undefined ? [] : [selected]);

      const source = map.getSource<GeoJSONSource>(SELECTED_AREA_SOURCE_ID);
      if (source !== undefined) {
        void source.setData(data);
        return;
      }

      map.addSource(SELECTED_AREA_SOURCE_ID, { type: 'geojson', data });
      // a white casing under the outline, so the dark line reads on dark ground as well
      addCampLayer(map, {
        id: SELECTED_AREA_CASING_LAYER_ID,
        type: 'line',
        source: SELECTED_AREA_SOURCE_ID,
        paint: { 'line-color': '#ffffff', 'line-width': 8, 'line-opacity': 0.85 },
      });
      addCampLayer(map, {
        id: SELECTED_AREA_OUTLINE_LAYER_ID,
        type: 'line',
        source: SELECTED_AREA_SOURCE_ID,
        paint: { 'line-color': SELECTED_MARKER_COLOR, 'line-width': 4, 'line-opacity': 0.9 },
      });
    });
  }, [map, annotations, currentAnnotation?.id]);

  // Effect for hover cursor (interactive polygons)
  useEffect(() => {
    if (!map) return;

    const handleMouseMove = (event: MapMouseEvent): void => {
      const features = map.queryRenderedFeatures(event.point, {
        layers: [AREA_FILL_LAYER_ID],
      });

      const hasInteractive = features.some(
        (f: MapGeoJSONFeature) => f.properties['isInteractive'] === true,
      );

      map.getCanvas().style.cursor = hasInteractive ? 'pointer' : '';
    };

    const handleMouseLeave = (): void => {
      map.getCanvas().style.cursor = '';
    };

    map.on('mousemove', AREA_FILL_LAYER_ID, handleMouseMove);
    map.on('mouseleave', AREA_FILL_LAYER_ID, handleMouseLeave);

    return (): void => {
      map.off('mousemove', AREA_FILL_LAYER_ID, handleMouseMove);
      map.off('mouseleave', AREA_FILL_LAYER_ID, handleMouseLeave);
    };
  }, [map]);

  // Effect for handling map click events
  useEffect(() => {
    if (!map) return;

    const handleClick = (event: MapMouseEvent): void => {
      // a tap on a marker opens the marker, not the area it stands in
      const markerLayers = PIN_LAYER_IDS.filter((id) => map.getLayer(id) !== undefined);
      if (
        markerLayers.length > 0 &&
        map.queryRenderedFeatures(event.point, { layers: markerLayers }).length > 0
      ) {
        return;
      }

      const features = map.queryRenderedFeatures(event.point, {
        layers: [AREA_FILL_LAYER_ID],
      });

      const clickedPolygons = annotations.filter(
        (poly) =>
          poly.isInteractive &&
          features.some((feature: MapGeoJSONFeature) => feature.properties['id'] === poly.id),
      );

      if (clickedPolygons.length === 0) {
        setClickedPolygonState(undefined);
        setCurrentAnnotation(undefined);
        return;
      }

      // Use the state captured in closure (added to deps) instead of functional update
      // to avoid side-effects (setCurrentAnnotation) inside reducer
      const previousState = clickedPolygonState;

      /* eslint-disable @typescript-eslint/no-unnecessary-condition */
      const sortedClickedPolygons = clickedPolygons.sort((a, b) =>
        (a.id ?? '').localeCompare(b.id ?? ''),
      );
      /* eslint-enable @typescript-eslint/no-unnecessary-condition */
      const currentIds = previousState?.polygons.map((p: CampMapAnnotationPolygon) => p.id).sort();
      const newIds = sortedClickedPolygons.map((p: CampMapAnnotationPolygon) => p.id).sort();

      const isSameSetOfPolygons =
        newIds.length === currentIds?.length &&
        newIds.every((id, index) => id === currentIds[index]);

      let nextState: ClickedFeaturesState;
      if (isSameSetOfPolygons === true && previousState && sortedClickedPolygons.length > 1) {
        const nextIndex = (previousState.currentIndex + 1) % sortedClickedPolygons.length;
        nextState = { polygons: sortedClickedPolygons, currentIndex: nextIndex };
      } else {
        nextState = { polygons: sortedClickedPolygons, currentIndex: 0 };
      }

      setClickedPolygonState(nextState);

      const selectedPolygon = nextState.polygons[nextState.currentIndex];
      if (selectedPolygon) {
        setCurrentAnnotation(selectedPolygon);
      }
    };

    map.on('click', handleClick);

    return (): void => {
      map.off('click', handleClick);
    };
  }, [map, annotations, setCurrentAnnotation, clickedPolygonState]);
};
