import {
  areaFillOpacity,
  areaFilter,
  areaLayers,
  buildAreaCollection,
} from '@/lib/camp-map/area-layers';
import { addBadgeImage, getBadgeImageId, type BadgeImage } from '@/lib/camp-map/camp-map-images';
import { AREA_FILL_LAYER_ID, SMOOTH_ICON_SIZE } from '@/lib/camp-map/camp-map-layers';
import { muteColor } from '@/lib/camp-map/mute-color';
import { PIN_RANK, pinOf } from '@/lib/camp-map/pin-tiers';
import { quartierMapLabel } from '@/lib/camp-map/quartier-areas';
import {
  quartierLabelLayer,
  quartierLabelsOf,
  quartierNameColor,
} from '@/lib/camp-map/quartier-label-layer';
import type { CampMapAnnotationPoint, CampMapAnnotationPolygon } from '@/types/camp-map';
import type {
  ExpressionSpecification,
  FilterSpecification,
  GeoJSONSource,
  LayerSpecification,
  LngLatBounds,
  Map as MapLibreMap,
} from 'maplibre-gl';

/*
The places around the one a small map is about, as its ground: the areas pale, the Quartiere with
their name, and the landmarks as small icons without one.
*/

const SOURCE_ID = 'preview-surroundings';

/** How much of their strength on the Karte the areas keep. */
const AREA_FILL_STRENGTH = 0.5;
const AREA_OUTLINE_STRENGTH = 0.45;

/** Everything is in one source, because each one costs a round trip to MapLibre's worker. */
type Role = 'area' | 'quartierName' | 'landmark' | 'reserved';

const hasRole = (role: Role): ExpressionSpecification => ['==', ['get', 'role'], role];

const pointFeature = (
  role: Role,
  coordinates: [number, number],
  properties: Record<string, unknown> = {},
): GeoJSON.Feature => ({
  type: 'Feature',
  properties: { ...properties, role },
  geometry: { type: 'Point', coordinates },
});

export interface Surroundings {
  areas: CampMapAnnotationPolygon[];
  landmarks: CampMapAnnotationPoint[];
}

const isPosition = (value: unknown): value is [number, number] =>
  Array.isArray(value) && typeof value[0] === 'number' && typeof value[1] === 'number';

/** Whether the box around these corners reaches into the view. */
const reachesInto = (corners: readonly [number, number][], view: LngLatBounds): boolean => {
  const longitudes = corners.map(([longitude]) => longitude);
  const latitudes = corners.map(([, latitude]) => latitude);
  return (
    Math.min(...longitudes) <= view.getEast() &&
    Math.max(...longitudes) >= view.getWest() &&
    Math.min(...latitudes) <= view.getNorth() &&
    Math.max(...latitudes) >= view.getSouth()
  );
};

/**
 * The areas and landmarks a small map shows around its own place: those in its view that the
 * Karte shows as well.
 * @param places what the device holds, which an older version may have stored in another shape
 * @param ownId the place the map is about
 * @param view what the map shows
 */
export const surroundingsOf = (
  places:
    | {
        campMapAnnotationPoints?: CampMapAnnotationPoint[];
        campMapAnnotationPolygons?: CampMapAnnotationPolygon[];
      }
    | undefined,
  ownId: string | undefined,
  view: LngLatBounds,
): Surroundings => {
  const { campMapAnnotationPoints: points, campMapAnnotationPolygons: polygons } = places ?? {};
  const isShown = ({
    id,
    hiddenOnDefaultMap,
  }: {
    id: string;
    hiddenOnDefaultMap?: boolean;
  }): boolean => id !== ownId && hiddenOnDefaultMap !== true;
  return {
    areas: (Array.isArray(polygons) ? polygons : []).filter((area) => {
      const corners: unknown = (area as Partial<CampMapAnnotationPolygon>).geometry?.coordinates;
      return (
        isShown(area) &&
        Array.isArray(corners) &&
        corners.length > 0 &&
        corners.every((corner) => isPosition(corner)) &&
        reachesInto(corners, view)
      );
    }),
    landmarks: (Array.isArray(points) ? points : []).filter((point) => {
      const position: unknown = (point as Partial<CampMapAnnotationPoint>).geometry?.coordinates;
      return (
        isShown(point) &&
        point.importance === 'high' &&
        isPosition(position) &&
        reachesInto([position], view)
      );
    }),
  };
};

const badgeOf = (
  landmark: CampMapAnnotationPoint,
  areas: readonly CampMapAnnotationPolygon[],
): { badge: BadgeImage; rank: number } => {
  const { tier, color } = pinOf(landmark, areas);
  return {
    rank: PIN_RANK[tier],
    badge: {
      icon: landmark.icon,
      color: muteColor(color, { saturation: 0.5, lightness: 0.3 }),
      // as small as a WC on the Karte
      tier: 'minor',
      isStarred: false,
      isRunning: false,
    },
  };
};

/** What the card draws above the map, as boxes in pixels around the middle of the map. */
interface ReservedBox {
  id: string;
  width: number;
  height: number;
  offset: [number, number];
}

const PIN_BOX: ReservedBox = { id: 'reserved-pin', width: 26, height: 38, offset: [0, -22] };

const creditBox = (map: MapLibreMap): ReservedBox => {
  const { clientWidth, clientHeight } = map.getContainer();
  return {
    id: 'reserved-credit',
    width: 90,
    height: 20,
    offset: [clientWidth / 2 - 48, clientHeight / 2 - 14],
  };
};

/**
 * MapLibre does not know the pin, the name and the credit, which are HTML above the map. An
 * invisible symbol of the same size keeps the names and icons of the map out of their way.
 */
const reservedLayer = (
  map: MapLibreMap,
  { id, width, height, offset }: ReservedBox,
): LayerSpecification => {
  if (!map.hasImage(id)) {
    map.addImage(id, { width, height, data: new Uint8Array(width * height * 4) });
  }
  return {
    id,
    type: 'symbol',
    source: SOURCE_ID,
    filter: hasRole('reserved'),
    layout: {
      'icon-image': id,
      'icon-offset': offset,
      'icon-overlap': 'always',
      'icon-padding': 0,
    },
  };
};

const surroundingAreaLayers = (): LayerSpecification[] =>
  areaLayers(false).flatMap((layer): LayerSpecification[] => {
    const filter = ['all', hasRole('area'), areaFilter(false)] as FilterSpecification;
    if (layer.type === 'fill' && layer.id === AREA_FILL_LAYER_ID) {
      const paint = { ...layer.paint, 'fill-opacity': areaFillOpacity(AREA_FILL_STRENGTH) };
      return [{ ...layer, source: SOURCE_ID, filter, paint }];
    }
    if (layer.type === 'line') {
      const paint = { ...layer.paint, 'line-opacity': AREA_OUTLINE_STRENGTH };
      return [{ ...layer, source: SOURCE_ID, filter, paint }];
    }
    return [];
  });

const landmarkLayer: LayerSpecification = {
  id: 'surrounding-landmarks',
  type: 'symbol',
  source: SOURCE_ID,
  filter: hasRole('landmark'),
  layout: {
    'icon-image': ['get', 'badge'],
    'icon-size': SMOOTH_ICON_SIZE,
    // the images have room around the badge for its shadow
    'icon-padding': -6,
    'symbol-sort-key': ['get', 'rank'],
  },
  paint: { 'icon-opacity': 0.85 },
};

const quartierNameLayer = {
  ...quartierLabelLayer,
  source: SOURCE_ID,
  // further out the names are larger than the Quartiere and cover the place itself
  minzoom: 13.5,
  filter: hasRole('quartierName'),
  layout: {
    'text-field': ['get', 'label'],
    'text-font': ['Frutiger Neue Condensed Medium'],
    'text-size': ['interpolate', ['linear'], ['zoom'], 14, 11, 16, 14],
    'text-max-width': 20,
    'text-padding': 0,
    // in the middle of its area, or a little below or above where the pin needs that place
    'text-variable-anchor-offset': ['center', [0, 0], 'top', [0, 0.7], 'bottom', [0, -0.7]],
  },
} as LayerSpecification;

/**
 * Draws the places around the one the map is about, or replaces those it shows.
 * @param options what the card shows above the map, with the middle of the name in pixels from the
 * middle of the map, and the layer the areas belong under
 */
export const drawSurroundings = async (
  map: MapLibreMap,
  { areas, landmarks }: Surroundings,
  {
    hasPin,
    nameCentre,
    belowLayerId,
    signal,
  }: {
    hasPin: boolean;
    nameCentre: [number, number] | undefined;
    belowLayerId: string | undefined;
    signal: AbortSignal;
  },
): Promise<void> => {
  const source = map.getSource<GeoJSONSource>(SOURCE_ID);
  if (source === undefined && areas.length === 0 && landmarks.length === 0) return;

  const badges = landmarks.map((landmark) => ({ landmark, ...badgeOf(landmark, areas) }));
  await Promise.all(badges.map(({ badge }) => addBadgeImage(map, badge)));
  if (signal.aborted) return;

  const data: GeoJSON.FeatureCollection = {
    type: 'FeatureCollection',
    features: [
      ...buildAreaCollection(areas).features.map((area) => ({
        ...area,
        properties: { ...area.properties, role: 'area' satisfies Role },
      })),
      ...quartierLabelsOf(areas).map(({ quartier, house, position }) =>
        pointFeature('quartierName', position, {
          label: quartierMapLabel(quartier, house),
          color: muteColor(quartierNameColor(house), { saturation: 0.6, lightness: 0 }),
        }),
      ),
      ...badges.map(({ landmark, badge, rank }) =>
        pointFeature('landmark', landmark.geometry.coordinates, {
          badge: getBadgeImageId(badge),
          rank,
        }),
      ),
      pointFeature('reserved', map.getCenter().toArray()),
    ],
  };
  if (source !== undefined) {
    // setData's promise never rejects: failures surface as `error` events on the map
    void source.setData(data);
    return;
  }

  map.addSource(SOURCE_ID, { type: 'geojson', data });
  for (const layer of surroundingAreaLayers()) map.addLayer(layer, belowLayerId);
  const boxes = [
    ...(hasPin ? [PIN_BOX] : []),
    ...(nameCentre === undefined
      ? []
      : [{ id: 'reserved-name', width: 92, height: 30, offset: nameCentre }]),
    creditBox(map),
  ];
  // what is on top is placed first, so the reserved boxes come last
  for (const layer of [
    landmarkLayer,
    quartierNameLayer,
    ...boxes.map((box) => reservedLayer(map, box)),
  ]) {
    map.addLayer(layer);
  }
};
