import { SELECTED_MARKER_COLOR } from '@/features/map/components/maplibre-renderer/dynamic-lucid-icon-renderer';
import { useMap } from '@/features/map/components/maplibre-renderer/map-context-provider';
import type { CampMapAnnotationPoint, CampMapAnnotationPolygon } from '@/features/map/types/types';
import type { FoundIds } from '@/features/map/utils/found-places';
import { byFound, FAINT } from '@/features/map/utils/found-places';
import {
  AREA_LABELS_SOURCE_ID,
  areaFillOpacity,
  areaFilter,
  areaLayers,
  AREAS_SOURCE_ID,
  buildAreaCollection,
  buildAreaLabelCollection,
} from '@/lib/camp-map/area-layers';
import {
  addCampLayer,
  AREA_FILL_LAYER_ID,
  AREA_LABELS_LAYER_ID,
  AREA_OUTLINE_LAYER_ID,
  PIN_LAYER_IDS,
  SELECTED_AREA_CASING_LAYER_ID,
  SELECTED_AREA_OUTLINE_LAYER_ID,
  whenStyleIsReady,
} from '@/lib/camp-map/camp-map-layers';
import type {
  GeoJSONSource,
  MapGeoJSONFeature,
  Map as MapLibreMap,
  MapMouseEvent,
} from 'maplibre-gl';
import { useEffect, useState } from 'react';

interface ClickedFeaturesState {
  polygons: CampMapAnnotationPolygon[];
  currentIndex: number;
}

const SELECTED_AREA_SOURCE_ID = 'selected-polygon-source';

/** How much of their strength the areas keep as the ground behind what was looked for. */
const DIMMED = 0.45;

const applyStrength = (map: MapLibreMap, dimAreas: boolean, foundIds: FoundIds): void => {
  const strength = dimAreas ? DIMMED : 1;
  map.setPaintProperty(
    AREA_FILL_LAYER_ID,
    'fill-opacity',
    byFound(foundIds, areaFillOpacity(strength), areaFillOpacity(DIMMED)),
  );
  map.setPaintProperty(AREA_OUTLINE_LAYER_ID, 'line-opacity', byFound(foundIds, strength, DIMMED));
  // the names of the areas would only be in the way of what a filter found
  map.setPaintProperty(
    AREA_LABELS_LAYER_ID,
    'text-opacity',
    dimAreas ? 0 : byFound(foundIds, 1, FAINT),
  );
};

export interface AreaOptions {
  /** draws the less important areas on the overview as well, for a map that shows only what was looked for */
  showAllZoomLevels?: boolean;
  /** fades the areas to the ground behind the pins a filter found */
  dimAreas?: boolean;
  /** draws these at every zoom level and fades all others */
  foundIds?: FoundIds;
}

export const useAnnotationPolygons = (
  annotations: CampMapAnnotationPolygon[],
  currentAnnotation: CampMapAnnotationPoint | CampMapAnnotationPolygon | undefined,
  setCurrentAnnotation: (
    annotation: CampMapAnnotationPoint | CampMapAnnotationPolygon | undefined,
  ) => void,
  { showAllZoomLevels = false, dimAreas = false, foundIds }: AreaOptions = {},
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
      const labels = buildAreaLabelCollection(annotations);
      const filter = areaFilter(showAllZoomLevels, foundIds);

      const source = map.getSource<GeoJSONSource>(AREAS_SOURCE_ID);
      if (source !== undefined) {
        // setData's promise never rejects: failures surface as `error` events on the map
        void source.setData(areas);
        void map.getSource<GeoJSONSource>(AREA_LABELS_SOURCE_ID)?.setData(labels);
        for (const id of [AREA_FILL_LAYER_ID, AREA_OUTLINE_LAYER_ID, AREA_LABELS_LAYER_ID]) {
          map.setFilter(id, filter);
        }
        applyStrength(map, dimAreas, foundIds);
        return;
      }

      map.addSource(AREAS_SOURCE_ID, { type: 'geojson', data: areas });
      map.addSource(AREA_LABELS_SOURCE_ID, { type: 'geojson', data: labels });
      for (const layer of areaLayers(showAllZoomLevels, foundIds)) addCampLayer(map, layer);
      applyStrength(map, dimAreas, foundIds);
    });
  }, [map, annotations, showAllZoomLevels, dimAreas, foundIds]);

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
