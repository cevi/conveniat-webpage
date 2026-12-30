import { environmentVariables } from '@/config/environment-variables';
import { loadMapAnnotations } from '@/features/map/api/load-map-annotations';
import { BADGE_DEFINITIONS, houseBadge, pinBadge } from '@/features/map/picture/badge-images';
import type { MapImage } from '@/features/map/picture/draw-layers';
import { drawLayers } from '@/features/map/picture/draw-layers';
import type { SourcePart } from '@/features/map/picture/map-features';
import { loadVectorSource, toSourcePart } from '@/features/map/picture/map-features';
import type { Point, Position, Projection, View } from '@/features/map/picture/projection';
import { createProjection, fitView } from '@/features/map/picture/projection';
import type {
  CampMapAnnotationPoint,
  CampMapAnnotationPolygon,
  MapQuartier,
} from '@/features/map/types/types';
import {
  AREA_LABELS_SOURCE_ID,
  areaLayers,
  AREAS_SOURCE_ID,
  buildAreaCollection,
  buildAreaLabelCollection,
} from '@/features/map/utils/area-layers';
import { getCampMapBearing } from '@/features/map/utils/camp-map-bearing';
import { CAMP_LAYER_ORDER } from '@/features/map/utils/camp-map-layers';
import { pinLayers, POINTS_SOURCE_ID } from '@/features/map/utils/pin-layers';
import { PIN_RANK, pinOf } from '@/features/map/utils/pin-tiers';
import { centreOfArea, quartierMapLabel } from '@/features/map/utils/quartier-areas';
import {
  QUARTIER_LABELS_SOURCE_ID,
  quartierLabelLayer,
  quartierLabelsOf,
  quartierNameColor,
} from '@/features/map/utils/quartier-label-layer';
import type { Locale } from '@/types/types';
import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Payload } from 'payload';

/*
A picture of the camp map for somebody who has no browser, like an MCP client. The app draws its
map with WebGL on the phone, which the server has not. This draws the same map from the same style
file, the same layers and the same data. Where the picture is about certain places, all the others
are drawn with less colour.
*/

const WIDTH = 1024;
const HEIGHT = 768;
/** Room between the places a picture is fitted to and its edge. */
const FIT_PADDING = 120;

export const MIN_ZOOM = 8;
export const MAX_ZOOM = 19;
/** Close enough to tell neighbouring places apart. */
const PLACE_ZOOM = 17;

/** What the places keep of their colour that a picture is not about, and how much lighter they are. */
const MUTED_SATURATION = 0.25;
const MUTED_LIGHTNESS = 0.35;

/** A place as it would be after a change nobody has saved. */
export interface ProposedPlace {
  /** the place it changes; absent for a new one */
  id?: string | undefined;
  title?: string | undefined;
  annotationType?: 'marker' | 'polygon' | undefined;
  /** one position for a marker, the corners for an area */
  positions?: Position[] | undefined;
  color?: string | undefined;
  icon?: string | undefined;
  importance?: CampMapAnnotationPoint['importance'] | undefined;
}

export interface CampMapPictureOptions {
  locale: Locale;
  /** the places the picture is fitted to; a hidden one is drawn when it is named here */
  placeIds: readonly string[];
  proposed: readonly ProposedPlace[];
  centre?: Position | undefined;
  /** as in the app, where the whole camp fits at about 15 */
  zoom?: number | undefined;
}

export interface DrawnPlace {
  id: string;
  title: string;
  isArea: boolean;
  isProposed: boolean;
  /** whether the app draws it at this zoom level and has room for it */
  isDrawn: boolean;
  /** where its pin or the middle of the area is, in pixels from the top left */
  at: Point;
}

export interface CampMapPicture {
  jpeg: Buffer;
  width: number;
  height: number;
  centre: Position;
  zoom: number;
  /** what is at the top, in degrees clockwise from north */
  bearing: number;
  /** what is inside the picture */
  places: DrawnPlace[];
  /** how many files of the ground and the fonts could not be loaded */
  missingFiles: number;
}

/** A place the picture was asked for does not exist. */
export class UnknownPlaceError extends Error {
  override name = 'UnknownPlaceError';
}

export interface MapPlace {
  id: string;
  title: string;
  isArea: boolean;
  isHidden: boolean;
  isProposed: boolean;
  positions: Position[];
  color: string;
  icon: string | null | undefined;
  importance: CampMapAnnotationPoint['importance'];
  hasLabel: boolean;
  quartier?: MapQuartier | undefined;
}

const DEFAULT_COLOR = '#78909c';

/** The places of the map, the areas first. */
export const toPlaces = (
  points: readonly CampMapAnnotationPoint[],
  polygons: readonly CampMapAnnotationPolygon[],
): MapPlace[] => {
  const shared = (place: CampMapAnnotationPoint | CampMapAnnotationPolygon): MapPlace => ({
    id: place.id,
    title: place.title,
    isArea: true,
    isHidden: place.hiddenOnDefaultMap === true,
    isProposed: false,
    positions: [],
    color: place.color,
    icon: place.icon,
    importance: place.importance,
    hasLabel: true,
    quartier: place.quartier,
  });
  return [
    ...polygons.map((place) => ({ ...shared(place), positions: place.geometry.coordinates })),
    ...points.map((place) => ({
      ...shared(place),
      isArea: false,
      positions: [place.geometry.coordinates],
      hasLabel: place.showLabel !== false,
    })),
  ];
};

const applyProposal = (
  { positions, annotationType, ...proposal }: ProposedPlace,
  index: number,
  stored: MapPlace | undefined,
): MapPlace => ({
  id: proposal.id ?? `new-${index + 1}`,
  title: proposal.title ?? stored?.title ?? '',
  isArea: annotationType === undefined ? (stored?.isArea ?? false) : annotationType === 'polygon',
  isHidden: false,
  isProposed: true,
  positions: positions ?? stored?.positions ?? [],
  color: proposal.color ?? stored?.color ?? DEFAULT_COLOR,
  icon: proposal.icon ?? stored?.icon,
  importance: proposal.importance ?? stored?.importance ?? 'high',
  hasLabel: true,
  quartier: stored?.quartier,
});

const withProposals = (stored: MapPlace[], proposed: readonly ProposedPlace[]): MapPlace[] => {
  const byId = new Map(stored.map((place) => [place.id, place]));
  const changed = proposed.map((proposal, index) => {
    const { id } = proposal;
    if (id !== undefined && !byId.has(id)) throw new UnknownPlaceError(id);
    return applyProposal(proposal, index, id === undefined ? undefined : byId.get(id));
  });
  const changedIds = new Set(changed.map(({ id }) => id));
  return [...stored.filter(({ id }) => !changedIds.has(id)), ...changed];
};

/** What the layers of the areas need to know of one. */
type AreaToDraw = Parameters<typeof buildAreaCollection>[0][number];

/** A place as the layers of the areas take it. */
export const toArea = (place: MapPlace): AreaToDraw => ({
  id: place.id,
  title: place.title,
  color: place.color,
  importance: place.importance,
  isInteractive: false,
  geometry: { coordinates: place.positions },
  quartier: place.quartier,
});

/** What the map of the app shows when it opens. */
export const openingView = (): View => {
  const [longitude = 0, latitude = 0] = environmentVariables.CAMP_MAP_INITIAL_MAP_CENTER.split(
    '/',
  ).map((degrees) => Number.parseFloat(degrees));
  return {
    centre: [longitude, latitude],
    // production skips the env validation, so this may be the raw string
    zoom: Number.parseFloat(String(environmentVariables.CAMP_MAP_INITIAL_ZOOM)),
    bearing: getCampMapBearing(),
  };
};

/** A pale version of a colour, near to its grey. */
const mute = (hexColor: string): string => {
  const value = Number.parseInt(hexColor.slice(1), 16);
  const channels = [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  const [red = 0, green = 0, blue = 0] = channels;
  const grey = 0.299 * red + 0.587 * green + 0.114 * blue;
  return `#${channels
    .map((channel) => grey + (channel - grey) * MUTED_SATURATION)
    .map((channel) => Math.round(channel + (255 - channel) * MUTED_LIGHTNESS))
    .map((channel) => channel.toString(16).padStart(2, '0'))
    .join('')}`;
};

type Source = Parameters<typeof toSourcePart>[0];

interface PlaceDrawing {
  layers: LayerSpecification[];
  sources: Record<string, Source>;
}

/** The layers of the app with these places in them. */
export const drawingOf = (
  places: readonly MapPlace[],
  {
    allAreas,
    images,
    isMuted,
    isAlwaysShown,
  }: {
    allAreas: readonly AreaToDraw[];
    /** gets the badges of the places */
    images: Map<string, MapImage>;
    isMuted: boolean;
    /** draws them at every zoom level, like what somebody looked for in the app */
    isAlwaysShown: boolean;
  },
): PlaceDrawing => {
  const toColor = isMuted ? mute : (color: string): string => color;
  const areas = places.filter(({ isArea }) => isArea).map((place) => toArea(place));

  const outlines = buildAreaCollection(areas).features.map((feature) => {
    const { color, outlineColor } = feature.properties as Record<string, string | undefined>;
    return {
      ...feature,
      properties: {
        ...feature.properties,
        color: toColor(color ?? DEFAULT_COLOR),
        outlineColor: toColor(outlineColor ?? DEFAULT_COLOR),
      },
    };
  });

  const pins = places.flatMap((place): Source[number][] => {
    const [coordinates] = place.positions;
    if (place.isArea || coordinates === undefined) return [];
    const { tier, color } = pinOf(
      {
        icon: place.icon as CampMapAnnotationPoint['icon'],
        importance: place.importance,
        color: place.color,
        geometry: { coordinates },
      },
      allAreas,
    );
    const look = { tier, color: toColor(color) };
    const badge = `${place.icon ?? ''}:${tier}:${look.color}`;
    images.set(badge, pinBadge(place.icon, look));
    return [
      {
        type: 'Feature',
        properties: {
          id: place.id,
          label: place.hasLabel ? place.title : '',
          badge,
          groupBadge: badge,
          tier,
          rank: PIN_RANK[tier],
          isBehindAnother: false,
        },
        geometry: { type: 'Point', coordinates },
      },
    ];
  });

  const quartiere = quartierLabelsOf(areas).map(({ quartier, house, position }): Source[number] => {
    const color = toColor(house.color);
    const badge = `${house.rufname}:${color}`;
    images.set(badge, houseBadge(house, color));
    return {
      type: 'Feature',
      properties: {
        house: badge,
        label: quartierMapLabel(quartier, house),
        color: toColor(quartierNameColor(house)),
      },
      geometry: { type: 'Point', coordinates: position },
    };
  });

  const layers = [
    ...areaLayers(isAlwaysShown),
    ...pinLayers(isAlwaysShown),
    quartierLabelLayer,
  ].toSorted((one, other) => CAMP_LAYER_ORDER.indexOf(one.id) - CAMP_LAYER_ORDER.indexOf(other.id));
  return {
    layers: layers.map((layer) => {
      const textColor = layer.type === 'symbol' ? layer.paint?.['text-color'] : undefined;
      if (typeof textColor !== 'string') return layer;
      const paint = { ...layer.paint, 'text-color': toColor(textColor) };
      return { ...layer, paint } as LayerSpecification;
    }),
    sources: {
      [AREAS_SOURCE_ID]: outlines,
      [AREA_LABELS_SOURCE_ID]: buildAreaLabelCollection(areas).features,
      [POINTS_SOURCE_ID]: pins,
      [QUARTIER_LABELS_SOURCE_ID]: quartiere,
    },
  };
};

/**
 * Puts several drawings on one map: the shapes of all of them under all names and pins, and the
 * last drawing on top, whose names also choose their room first.
 */
const combine = (drawings: readonly PlaceDrawing[]): PlaceDrawing => {
  const layers = drawings.flatMap((drawing, index) =>
    drawing.layers.map((layer) => ({
      ...layer,
      id: `${layer.id}-${index}`,
      ...('source' in layer && { source: `${String(layer.source)}-${index}` }),
    })),
  ) as LayerSpecification[];
  return {
    layers: [
      ...layers.filter(({ type }) => type !== 'symbol'),
      ...layers.filter(({ type }) => type === 'symbol'),
    ],
    sources: Object.fromEntries(
      drawings.flatMap(({ sources }, index) =>
        Object.entries(sources).map(([id, source]) => [`${id}-${index}`, source]),
      ),
    ),
  };
};

/** The app's own style of the ground. */
export const loadGroundStyle = async (): Promise<StyleSpecification> => {
  const file = path.join(process.cwd(), 'public', 'vector-map', 'camp_style.json');
  return JSON.parse(await readFile(file, 'utf8')) as StyleSpecification;
};

/** The style of the ground, and its tiles in the picture. */
const loadGround = async (
  zoom: number,
  projection: Projection,
): Promise<{
  style: StyleSpecification;
  sources: Record<string, SourcePart[]>;
  missing: number;
}> => {
  const style = await loadGroundStyle();
  const loaded = await Promise.all(
    Object.entries(style.sources).map(async ([id, source]) => {
      const url = 'url' in source ? (source.url ?? '') : '';
      return { id, ...(await loadVectorSource(url, zoom, projection)) };
    }),
  );
  return {
    style,
    sources: Object.fromEntries(loaded.map(({ id, parts }) => [id, parts])),
    missing: loaded.reduce((sum, { missing }) => sum + missing, 0),
  };
};

const isInside = ({ x, y }: Point): boolean => x >= 0 && y >= 0 && x <= WIDTH && y <= HEIGHT;

/**
 * Draws the camp map as a picture that looks like the map in the app. The places it is about, the
 * proposed ones and those in `placeIds`, are drawn at every zoom level and in their own colours,
 * all others with less colour.
 *
 * Reads the places like the app does for everybody, so the caller checks who is asking.
 *
 * @throws UnknownPlaceError for a place id that is not on the map
 */
export const renderCampMap = async (
  payload: Payload,
  { locale, placeIds, proposed, centre, zoom }: CampMapPictureOptions,
): Promise<CampMapPicture> => {
  const { campMapAnnotationPoints, campMapAnnotationPolygons } = await loadMapAnnotations(
    payload,
    locale,
  );
  const places = withProposals(
    toPlaces(campMapAnnotationPoints, campMapAnnotationPolygons),
    proposed,
  );
  const known = new Set(places.map(({ id }) => id));
  const unknown = placeIds.find((id) => !known.has(id));
  if (unknown !== undefined) throw new UnknownPlaceError(unknown);

  const isFocused = ({ id, isProposed }: MapPlace): boolean => isProposed || placeIds.includes(id);
  const shown = places.filter((place) => !place.isHidden || isFocused(place));
  const focused = shown.filter((place) => isFocused(place));
  const others = shown.filter((place) => !isFocused(place));

  const opening = openingView();
  const fitted =
    fitView(
      focused.flatMap(({ positions }) => positions),
      {
        bearing: opening.bearing,
        room: { width: WIDTH - 2 * FIT_PADDING, height: HEIGHT - 2 * FIT_PADDING },
        minZoom: MIN_ZOOM,
        maxZoom: PLACE_ZOOM,
      },
    ) ?? opening;
  const view: View = {
    ...fitted,
    ...(centre === undefined ? {} : { centre, zoom: PLACE_ZOOM }),
    ...(zoom === undefined ? {} : { zoom }),
  };

  const size = { width: WIDTH, height: HEIGHT };
  const projection = createProjection(view, size);
  const images = new Map<string, MapImage>();
  const allAreas = shown.filter(({ isArea }) => isArea).map((place) => toArea(place));
  const drawing = combine([
    drawingOf(others, {
      allAreas,
      images,
      isMuted: focused.length > 0,
      isAlwaysShown: false,
    }),
    drawingOf(focused, { allAreas, images, isMuted: false, isAlwaysShown: true }),
  ]);

  const ground = await loadGround(view.zoom, projection);
  const sources = Object.entries(drawing.sources).map(([id, features]) => [
    id,
    [toSourcePart(features, projection)],
  ]);
  const { jpeg, drawnIds, missing } = await drawLayers({
    layers: [...ground.style.layers, ...drawing.layers],
    sources: {
      ...ground.sources,
      ...(Object.fromEntries(sources) as Record<string, SourcePart[]>),
    },
    images,
    glyphs: String(ground.style.glyphs),
    definitions: BADGE_DEFINITIONS,
    zoom: view.zoom,
    size,
  });

  const inPicture = shown.flatMap((place): DrawnPlace[] => {
    const corners = place.positions.map((position) => projection.toPixel(position));
    const [at] = place.isArea ? [projection.toPixel(centreOfArea(place.positions))] : corners;
    if (at === undefined || ![at, ...corners].some((point) => isInside(point))) return [];
    return [
      {
        id: place.id,
        title: place.title,
        isArea: place.isArea,
        isProposed: place.isProposed,
        isDrawn: drawnIds.has(place.id),
        at: { x: Math.round(at.x), y: Math.round(at.y) },
      },
    ];
  });
  return { jpeg, ...size, ...view, places: inPicture, missingFiles: ground.missing + missing };
};
