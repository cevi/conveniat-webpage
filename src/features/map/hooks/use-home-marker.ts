import { useMap } from '@/features/map/components/maplibre-renderer/map-context-provider';
import type { CampMapAnnotationPolygon } from '@/features/map/types/types';
import {
  addHomeSignImage,
  HOME_SIGN_IMAGE_ID,
  SMOOTH_ICON_SIZE,
} from '@/features/map/utils/camp-map-images';
import {
  addCampLayer,
  HOME_CASING_LAYER_ID,
  HOME_LABEL_LAYER_ID,
  HOME_OUTLINE_LAYER_ID,
  whenStyleIsReady,
} from '@/features/map/utils/camp-map-layers';
import { homeAreasOf, leftEdgeOfArea, ringOfArea } from '@/features/map/utils/quartier-areas';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { useTRPC } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { useQuery } from '@tanstack/react-query';
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import { useEffect, useMemo } from 'react';

const OUTLINE_SOURCE_ID = 'home-quartier-source';
const LABEL_SOURCE_ID = 'home-quartier-label-source';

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
  features: areas.flatMap(({ geometry }) => {
    const position = leftEdgeOfArea(geometry.coordinates, bearing);
    if (position === undefined) return [];
    return [
      {
        type: 'Feature',
        properties: { label },
        geometry: { type: 'Point', coordinates: position },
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
    layout: {
      'icon-image': HOME_SIGN_IMAGE_ID,
      'icon-size': SMOOTH_ICON_SIZE,
      'icon-text-fit': 'width',
      'icon-overlap': 'always',
      // its end lies on the Quartier, whose own name keeps its room there
      'icon-padding': -10,
      'text-field': ['get', 'label'],
      'text-font': ['Frutiger Neue Medium'],
      'text-size': 12.5,
      'text-max-width': 20,
      // the end of the sign lies on the outline, the rest of it outside the Quartier
      'text-anchor': 'right',
      'text-offset': [-0.3, 0],
      'text-overlap': 'always',
    },
    paint: { 'text-color': '#ffffff' },
  });
};

const applyStrength = (map: MapLibreMap, dimAreas: boolean): void => {
  map.setPaintProperty(HOME_CASING_LAYER_ID, 'line-opacity', dimAreas ? 0.5 : 0.9);
  map.setPaintProperty(HOME_OUTLINE_LAYER_ID, 'line-opacity', dimAreas ? 0.55 : 1);
};

/**
 * Marks the user's own Quartier on the camp map with a green outline and a "Mein Quartier" sign
 * hanging on its left side (#493).
 * @param areas the areas on the map
 * @param isCampMap asks for the user's Quartiere; any other map only reads what is cached
 * @param dimAreas fades the outline and takes the sign away, behind the pins of a filter
 */
export const useHomeMarker = (
  areas: readonly CampMapAnnotationPolygon[],
  isCampMap: boolean,
  dimAreas = false,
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

  useEffect(() => {
    if (!map) return;
    let cancelled = false;

    const labelledAreas = dimAreas ? [] : homeAreas;
    // hung on the left side again once the map was turned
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
        applyStrength(map, dimAreas);
        return;
      }
      if (homeAreas.length === 0) return;

      await addHomeSignImage(map);
      if (cancelled) return;
      map.addSource(OUTLINE_SOURCE_ID, { type: 'geojson', data: buildOutlines(homeAreas) });
      map.addSource(LABEL_SOURCE_ID, {
        type: 'geojson',
        data: buildLabels(labelledAreas, map.getBearing(), label),
      });
      addHomeLayers(map);
      applyStrength(map, dimAreas);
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
  }, [map, homeAreas, label, dimAreas]);
};
