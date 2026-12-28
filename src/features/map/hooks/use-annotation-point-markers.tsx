import { DynamicLucidIconRenderer } from '@/features/map/components/maplibre-renderer/dynamic-lucid-icon-renderer';
import { useMap } from '@/features/map/components/maplibre-renderer/map-context-provider';
import type { CampMapAnnotationPoint, CampMapAnnotationPolygon } from '@/features/map/types/types';
import type { BadgeImage } from '@/features/map/utils/camp-map-images';
import { addBadgeImage, getBadgeImageId } from '@/features/map/utils/camp-map-images';
import {
  addCampLayer,
  CLOSE_UP_PINS_LAYER_ID,
  OVERVIEW_PINS_LAYER_ID,
  PIN_LAYER_IDS,
  whenStyleIsReady,
} from '@/features/map/utils/camp-map-layers';
import {
  overviewFilter,
  pinLayers,
  POINTS_SOURCE_ID,
  SPLIT_GROUPS_MIN_ZOOM,
} from '@/features/map/utils/pin-layers';
import { PIN_RANK, pinOf } from '@/features/map/utils/pin-tiers';
import { groupPinsAtSameSpot } from '@/features/map/utils/pins-at-same-spot';
import { useStar } from '@/hooks/use-star';
import { reactToDomElement } from '@/utils/react-to-dom-element';
import type { GeoJSONSource, MapLayerMouseEvent, Map as MapLibreMap } from 'maplibre-gl';
import { Marker } from 'maplibre-gl';
import { useEffect } from 'react';

export interface PinOptions {
  /** the areas of the whole map, whatever a search leaves of them, to tell a Quartierplatz */
  areas: readonly CampMapAnnotationPolygon[];
  /** the places where a programme block runs now */
  runningPlaceIds: ReadonlySet<string>;
  /** draws every pin at every zoom level, for a map that shows only what was looked for */
  showAllZoomLevels?: boolean;
}

/**
 * What a search or a filter found is drawn completely: the small pins on the overview as well, and
 * each pin even where two overlap, its name only where there is room.
 */
const showEveryPin = (map: MapLibreMap, isOn: boolean): void => {
  map.setFilter(OVERVIEW_PINS_LAYER_ID, overviewFilter(isOn));
  for (const layerId of [OVERVIEW_PINS_LAYER_ID, CLOSE_UP_PINS_LAYER_ID]) {
    map.setLayoutProperty(layerId, 'icon-overlap', isOn ? 'always' : 'never');
  }
};

export const useAnnotationPointMarkers = (
  annotations: CampMapAnnotationPoint[],
  currentAnnotation: CampMapAnnotationPoint | CampMapAnnotationPolygon | undefined,
  setCurrentAnnotation: (annotation: CampMapAnnotationPoint | undefined) => void,
  { areas, runningPlaceIds, showAllZoomLevels = false }: PinOptions,
): void => {
  const map = useMap();
  const { starredEntries } = useStar();
  const selectedId = currentAnnotation?.id;

  // the markers, as symbol layers; the selected one is drawn separately as a pin
  useEffect(() => {
    if (!map) return;
    let cancelled = false;

    const pins = annotations
      .filter((annotation) => annotation.id !== selectedId)
      .map((annotation) => {
        const { tier, color } = pinOf(annotation, areas);
        const badge: BadgeImage = {
          icon: annotation.icon,
          color,
          tier,
          isStarred: starredEntries.has(annotation.id),
          isRunning: runningPlaceIds.has(annotation.id),
        };
        return {
          annotation,
          badge,
          icon: annotation.icon,
          rank: PIN_RANK[tier],
          position: annotation.geometry.coordinates,
        };
      });
    // only what was looked for is counted: elsewhere the collision detection makes room
    const groups = showAllZoomLevels
      ? groupPinsAtSameSpot(pins)
      : pins.map((pin): [typeof pin] => [pin]);
    const drawnPins = groups.flatMap((group) =>
      group.map((pin, index) => ({
        ...pin,
        isBehindAnother: index > 0,
        groupSize: group.length,
        groupBadge: {
          ...pin.badge,
          isStarred: group.some(({ badge }) => badge.isStarred),
          isRunning: group.some(({ badge }) => badge.isRunning),
          count: group.length,
        },
      })),
    );

    const update = async (): Promise<void> => {
      await Promise.all(
        drawnPins
          .flatMap(({ badge, groupBadge }) => [badge, groupBadge])
          .map((badge) => addBadgeImage(map, badge)),
      );
      if (cancelled) return;

      const data: GeoJSON.FeatureCollection<GeoJSON.Point> = {
        type: 'FeatureCollection',
        features: drawnPins.map(({ annotation, badge, rank, ...group }) => ({
          type: 'Feature',
          properties: {
            id: annotation.id,
            // an annotation can opt out of having its title on the map
            label: annotation.showLabel === false ? '' : annotation.title,
            badge: getBadgeImageId(badge),
            tier: badge.tier,
            rank,
            groupBadge: getBadgeImageId(group.groupBadge),
            groupSize: group.groupSize,
            isBehindAnother: group.isBehindAnother,
          },
          geometry: { type: 'Point', coordinates: annotation.geometry.coordinates },
        })),
      };
      const source = map.getSource<GeoJSONSource>(POINTS_SOURCE_ID);
      if (source === undefined) {
        map.addSource(POINTS_SOURCE_ID, { type: 'geojson', data });
        for (const layer of pinLayers(showAllZoomLevels)) addCampLayer(map, layer);
      } else {
        void source.setData(data);
      }
      showEveryPin(map, showAllZoomLevels);
    };

    const stopWaiting = whenStyleIsReady(map, POINTS_SOURCE_ID, () => {
      update().catch((error: unknown) => {
        // leaving the Karte removes the map while badge images are still decoding
        if (cancelled) return;
        console.error('Drawing the map markers failed:', error);
      });
    });

    return (): void => {
      cancelled = true;
      stopWaiting();
    };
  }, [map, annotations, areas, selectedId, starredEntries, runningPlaceIds, showAllZoomLevels]);

  // the selected annotation, drawn as a dropped pin with its name
  useEffect(() => {
    if (!map) return;
    const selected = annotations.find((annotation) => annotation.id === selectedId);
    if (selected === undefined) return;

    const element = reactToDomElement(
      <DynamicLucidIconRenderer
        icon={selected.icon}
        color={selected.color}
        isSelected
        label={selected.showLabel === false ? undefined : selected.title}
      />,
    );
    element.id = `marker-${selected.id}`;
    const marker = new Marker({ element, anchor: 'bottom' })
      .setLngLat(selected.geometry.coordinates)
      .addTo(map);

    return (): void => {
      marker.remove();
    };
  }, [map, annotations, selectedId]);

  // opening an annotation by tapping its marker; a tap on one with a count shows the places apart
  useEffect(() => {
    if (!map) return;

    const handleClick = (event: MapLayerMouseEvent): void => {
      const properties = event.features?.[0]?.properties;
      const id: unknown = properties?.['id'];
      const annotation = annotations.find((candidate) => candidate.id === id);
      if (annotation === undefined) return;
      if (Number(properties?.['groupSize']) > 1 && map.getZoom() < SPLIT_GROUPS_MIN_ZOOM) {
        map.easeTo({ center: annotation.geometry.coordinates, zoom: SPLIT_GROUPS_MIN_ZOOM });
        return;
      }
      setCurrentAnnotation(annotation);
    };
    const showPointer = (): void => {
      map.getCanvas().style.cursor = 'pointer';
    };
    const resetPointer = (): void => {
      map.getCanvas().style.cursor = '';
    };

    // one listener for all layers: a tap opens the topmost place under the finger, and only that
    const layerIds = [...PIN_LAYER_IDS];
    map.on('click', layerIds, handleClick);
    map.on('mouseenter', layerIds, showPointer);
    map.on('mouseleave', layerIds, resetPointer);

    return (): void => {
      map.off('click', layerIds, handleClick);
      map.off('mouseenter', layerIds, showPointer);
      map.off('mouseleave', layerIds, resetPointer);
    };
  }, [map, annotations, setCurrentAnnotation]);
};
