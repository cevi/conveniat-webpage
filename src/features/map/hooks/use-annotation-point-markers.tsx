import { DynamicLucidIconRenderer } from '@/features/map/components/maplibre-renderer/dynamic-lucid-icon-renderer';
import { useMap } from '@/features/map/components/maplibre-renderer/map-context-provider';
import type { CampMapAnnotationPoint, CampMapAnnotationPolygon } from '@/features/map/types/types';
import type { BadgeImage } from '@/features/map/utils/camp-map-images';
import {
  addBadgeImage,
  getBadgeImageId,
  SMOOTH_ICON_SIZE,
} from '@/features/map/utils/camp-map-images';
import {
  addCampLayer,
  CLOSE_UP_PINS_LAYER_ID,
  LANDMARK_LABELS_LAYER_ID,
  LANDMARK_PINS_LAYER_ID,
  OVERVIEW_PINS_LAYER_ID,
  PIN_LAYER_IDS,
  whenStyleIsReady,
} from '@/features/map/utils/camp-map-layers';
import type { PinTier } from '@/features/map/utils/pin-tiers';
import { PIN_RANK, pinOf } from '@/features/map/utils/pin-tiers';
import { groupPinsAtSameSpot } from '@/features/map/utils/pins-at-same-spot';
import { useStar } from '@/hooks/use-star';
import { reactToDomElement } from '@/utils/react-to-dom-element';
import type {
  ExpressionSpecification,
  FilterSpecification,
  GeoJSONSource,
  MapLayerMouseEvent,
  Map as MapLibreMap,
  SymbolLayerSpecification,
} from 'maplibre-gl';
import { Marker } from 'maplibre-gl';
import { useEffect } from 'react';

const POINTS_SOURCE_ID = 'annotation-points-source';

/** Zoom level from which small pins are drawn and the names of the regular ones appear. */
const CLOSE_UP_MIN_ZOOM = 15.5;

/** Zoom level from which the small pins have their name too: a WC speaks for itself until then. */
const MINOR_NAMES_MIN_ZOOM = 17;

/**
 * Zoom level from which the places at one spot stand side by side. Whole, because MapLibre
 * evaluates a filter once per tile.
 */
const SPLIT_GROUPS_MIN_ZOOM = 17;

export interface PinOptions {
  /** the areas of the whole map, whatever a search leaves of them, to tell a Quartierplatz */
  areas: readonly CampMapAnnotationPolygon[];
  /** the places where a programme block runs now */
  runningPlaceIds: ReadonlySet<string>;
  /** draws every pin at every zoom level, for a map that shows only what was looked for */
  showAllZoomLevels?: boolean;
}

const TIER = ['get', 'tier'] satisfies ExpressionSpecification;
const LABEL = ['get', 'label'] satisfies ExpressionSpecification;

/** The pins of these tiers, without those another pin stands for until the map is close enough. */
const pinsOf = (...tiers: PinTier[]): FilterSpecification => [
  'all',
  ['in', TIER, ['literal', tiers]],
  ['any', ['!', ['get', 'isBehindAnother']], ['>=', ['zoom'], SPLIT_GROUPS_MIN_ZOOM]],
];

const landmarkFilter = pinsOf('emergency', 'landmark');
const closeUpFilter = pinsOf('regular', 'minor');
const overviewFilter = (showAllZoomLevels: boolean): FilterSpecification =>
  showAllZoomLevels ? closeUpFilter : pinsOf('regular');

/**
 * Adds the layers of the pins.
 *
 * The Notfall and the landmarks are always there. The other pins and all names are placed by
 * MapLibre's collision detection in order of their rank: where two would overlap, the less
 * important one is left out, and zooming in makes room for it.
 */
const addPinLayers = (map: MapLibreMap): void => {
  const icon: SymbolLayerSpecification['layout'] = {
    'icon-image': [
      'step',
      ['zoom'],
      ['get', 'groupBadge'],
      SPLIT_GROUPS_MIN_ZOOM,
      ['get', 'badge'],
    ],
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

  addCampLayer(map, {
    id: OVERVIEW_PINS_LAYER_ID,
    type: 'symbol',
    source: POINTS_SOURCE_ID,
    maxzoom: CLOSE_UP_MIN_ZOOM,
    filter: overviewFilter(false),
    layout: icon,
  });
  addCampLayer(map, {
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
  });
  addCampLayer(map, {
    id: LANDMARK_LABELS_LAYER_ID,
    type: 'symbol',
    source: POINTS_SOURCE_ID,
    filter: landmarkFilter,
    layout: { ...text, 'text-field': LABEL, 'text-size': 13.5, 'text-radial-offset': 1.5 },
    paint,
  });
  addCampLayer(map, {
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
  });
};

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
        addPinLayers(map);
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
