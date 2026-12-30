import { useMap } from '@/features/map/components/maplibre-renderer/map-context-provider';
import type { CampMapAnnotationPolygon } from '@/features/map/types/types';
import type { FoundIds } from '@/features/map/utils/found-places';
import { FAINT } from '@/features/map/utils/found-places';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import {
  addHomeSignImages,
  HOME_NAME_IMAGE_ID,
  HOME_SIGN_IMAGE_ID,
} from '@/lib/camp-map/camp-map-images';
import {
  addCampLayer,
  HOME_CASING_LAYER_ID,
  HOME_LABEL_LAYER_ID,
  HOME_NAME_LAYER_ID,
  HOME_OUTLINE_LAYER_ID,
  SMOOTH_ICON_SIZE,
  whenStyleIsReady,
} from '@/lib/camp-map/camp-map-layers';
import {
  centreOfArea,
  homeAreasOf,
  houseOfArea,
  quartierMapLabel,
  ringOfArea,
  topEdgeOfArea,
} from '@/lib/camp-map/quartier-areas';
import { useTRPC } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { shortQuartierName } from '@/utils/quartier-names';
import { useQuery } from '@tanstack/react-query';
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import { useEffect, useMemo } from 'react';

const OUTLINE_SOURCE_ID = 'home-quartier-source';
const LABEL_SOURCE_ID = 'home-quartier-label-source';

/**
 * From this zoom level the own Quartier has room for the sign on its upper side. Further out the
 * sign would cover the name of the Quartier above, so there its own name becomes one.
 */
const SIGN_MIN_ZOOM = 15.5;

const myQuartierText: StaticTranslationString = {
  de: 'Mein Quartier',
  en: 'My Quartier',
  fr: 'Mon Quartier',
};

const buildOutlines = (
  areas: readonly CampMapAnnotationPolygon[],
): GeoJSON.FeatureCollection<GeoJSON.Polygon> => ({
  type: 'FeatureCollection',
  features: areas.map(({ geometry }) => ({
    type: 'Feature',
    properties: {},
    geometry: { type: 'Polygon', coordinates: ringOfArea(geometry.coordinates) },
  })),
});

const buildLabels = (
  areas: readonly CampMapAnnotationPolygon[],
  bearing: number,
  label: string,
): GeoJSON.FeatureCollection<GeoJSON.Point> => ({
  type: 'FeatureCollection',
  features: areas.flatMap(({ geometry, quartier }) => {
    const position = topEdgeOfArea(geometry.coordinates, bearing);
    if (position === undefined) return [];
    const house = houseOfArea({ quartier });
    const name =
      quartier === undefined || house === undefined
        ? { short: label, label }
        : { short: shortQuartierName(quartier), label: quartierMapLabel(quartier, house) };
    return [
      {
        type: 'Feature',
        properties: { kind: 'sign', label },
        geometry: { type: 'Point', coordinates: position },
      },
      {
        type: 'Feature',
        properties: { kind: 'name', ...name },
        geometry: { type: 'Point', coordinates: centreOfArea(geometry.coordinates) },
      },
    ];
  }),
});

const addHomeLayers = (map: MapLibreMap): void => {
  // a white casing keeps the green apart from the outlines of the neighbours
  addCampLayer(map, {
    id: HOME_CASING_LAYER_ID,
    type: 'line',
    source: OUTLINE_SOURCE_ID,
    layout: { 'line-join': 'round' },
    paint: { 'line-color': '#ffffff', 'line-width': 6 },
  });
  addCampLayer(map, {
    id: HOME_OUTLINE_LAYER_ID,
    type: 'line',
    source: OUTLINE_SOURCE_ID,
    layout: { 'line-join': 'round' },
    paint: { 'line-color': '#47564C', 'line-width': 3 },
  });
  addCampLayer(map, {
    id: HOME_LABEL_LAYER_ID,
    type: 'symbol',
    source: LABEL_SOURCE_ID,
    minzoom: SIGN_MIN_ZOOM,
    filter: ['==', ['get', 'kind'], 'sign'],
    layout: {
      'icon-image': HOME_SIGN_IMAGE_ID,
      'icon-size': SMOOTH_ICON_SIZE,
      'icon-text-fit': 'width',
      'icon-overlap': 'always',
      // it covers a little of the Quartiere on both sides, whose names keep their room there
      'icon-padding': -10,
      'text-field': ['get', 'label'],
      'text-font': ['Frutiger Neue Medium'],
      'text-size': 12.5,
      'text-max-width': 20,
      // a little above the outline, clear of the animal under it
      'text-offset': [0, -0.4],
      'text-overlap': 'always',
    },
    paint: { 'text-color': '#ffffff' },
  });
  // stands on the plain name of the Quartier (use-quartier-labels.ts), which finds no room then
  addCampLayer(map, {
    id: HOME_NAME_LAYER_ID,
    type: 'symbol',
    source: LABEL_SOURCE_ID,
    maxzoom: SIGN_MIN_ZOOM,
    filter: ['==', ['get', 'kind'], 'name'],
    layout: {
      'icon-image': HOME_NAME_IMAGE_ID,
      'icon-size': SMOOTH_ICON_SIZE,
      'icon-text-fit': 'width',
      'icon-overlap': 'always',
      // the room the image has around the sign for its shadow
      'icon-padding': -6,
      // where the Quartiere are too small for their names, its number has to do
      'text-field': ['step', ['zoom'], ['get', 'short'], 14, ['get', 'label']],
      'text-font': ['Frutiger Neue Condensed Medium'],
      // the same at every zoom level: MapLibre fits the sign to the text once per tile
      'text-size': 12,
      'text-max-width': 20,
      // under the animal, and to the right by half the room of the house, which centres the sign
      'text-offset': [0.45, 1.3],
      'text-overlap': 'always',
    },
    paint: { 'text-color': '#ffffff' },
  });
};

const applyStrength = (map: MapLibreMap, dimAreas: boolean, isFaint: boolean): void => {
  const isBehind = dimAreas || isFaint;
  map.setPaintProperty(HOME_CASING_LAYER_ID, 'line-opacity', isBehind ? 0.5 : 0.9);
  map.setPaintProperty(HOME_OUTLINE_LAYER_ID, 'line-opacity', isBehind ? 0.55 : 1);
  for (const layerId of [HOME_LABEL_LAYER_ID, HOME_NAME_LAYER_ID]) {
    map.setPaintProperty(layerId, 'icon-opacity', isFaint ? FAINT : 1);
    map.setPaintProperty(layerId, 'text-opacity', isFaint ? FAINT : 1);
  }
};

/**
 * Marks the user's own Quartier on the camp map with a green outline and a "Mein Quartier" sign
 * in the middle of its upper side (#493). On the overview its name is the sign, with the same house
 * in front of it.
 * @param areas the areas on the map
 * @param isCampMap asks for the user's Quartiere; any other map only reads what is cached
 * @param dimAreas fades the outline and takes the sign away, behind the pins of a filter
 * @param foundIds fades the mark unless the own Quartier is among these
 */
export const useHomeMarker = (
  areas: readonly CampMapAnnotationPolygon[],
  isCampMap: boolean,
  dimAreas = false,
  foundIds?: FoundIds,
): void => {
  const map = useMap();
  const trpc = useTRPC();
  const label = myQuartierText[useCurrentLocale(i18nConfig) as Locale];
  const { data: myQuartiere } = useQuery(
    trpc.schedule.getMyQuartiere.queryOptions(undefined, {
      staleTime: 1000 * 60 * 5,
      enabled: isCampMap,
    }),
  );
  const homeAreas = useMemo(
    () =>
      // the persisted query cache may hold anything an older version stored under this key
      homeAreasOf(areas, Array.isArray(myQuartiere) ? myQuartiere : []).filter(
        ({ geometry }) => geometry.coordinates.length > 0,
      ),
    [areas, myQuartiere],
  );

  const isFaint = foundIds !== undefined && !homeAreas.some(({ id }) => foundIds.has(id));

  useEffect(() => {
    if (!map) return;
    let cancelled = false;

    const labelledAreas = dimAreas ? [] : homeAreas;
    // put on the upper side again once the map was turned
    const placeLabels = (): void => {
      void map
        .getSource<GeoJSONSource>(LABEL_SOURCE_ID)
        ?.setData(buildLabels(labelledAreas, map.getBearing(), label));
    };

    const update = async (): Promise<void> => {
      const source = map.getSource<GeoJSONSource>(OUTLINE_SOURCE_ID);
      if (source !== undefined) {
        void source.setData(buildOutlines(homeAreas));
        placeLabels();
        applyStrength(map, dimAreas, isFaint);
        return;
      }
      if (homeAreas.length === 0) return;

      await addHomeSignImages(map);
      if (cancelled) return;
      map.addSource(OUTLINE_SOURCE_ID, { type: 'geojson', data: buildOutlines(homeAreas) });
      map.addSource(LABEL_SOURCE_ID, {
        type: 'geojson',
        data: buildLabels(labelledAreas, map.getBearing(), label),
      });
      addHomeLayers(map);
      applyStrength(map, dimAreas, isFaint);
    };

    const stopWaiting = whenStyleIsReady(map, OUTLINE_SOURCE_ID, () => {
      update().catch((error: unknown) => {
        // leaving the Karte removes the map while the sign is still decoding
        if (cancelled) return;
        console.error('Marking the own Quartier failed:', error);
      });
    });
    map.on('rotateend', placeLabels);

    return (): void => {
      cancelled = true;
      stopWaiting();
      map.off('rotateend', placeLabels);
    };
  }, [map, homeAreas, label, dimAreas, isFaint]);
};
