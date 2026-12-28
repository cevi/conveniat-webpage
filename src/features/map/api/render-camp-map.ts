/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access -- ESLint cannot resolve sharp's types */
import { environmentVariables } from '@/config/environment-variables';
import { loadMapAnnotations } from '@/features/map/api/load-map-annotations';
import type {
  CampMapAnnotationPoint,
  CampMapAnnotationPolygon,
  MapQuartier,
} from '@/features/map/types/types';
import { annotationIconSvg } from '@/features/map/utils/annotation-icon-svg';
import { getMarkerLabelColor } from '@/features/map/utils/marker-label-color';
import { PIN_DIAMETER, PIN_RANK, pinOf } from '@/features/map/utils/pin-tiers';
import { placeLabels } from '@/features/map/utils/place-labels';
import {
  areaColorOf,
  centreOfArea,
  houseOfArea,
  quartierMapLabel,
} from '@/features/map/utils/quartier-areas';
import type { Locale } from '@/types/types';
import path from 'node:path';
import type { Payload } from 'payload';
import sharp from 'sharp';

/*
A picture of the camp map for somebody who has no browser, like an MCP client. The app draws its
map with WebGL on the phone, which the server has not. This draws the same places with the same
colours, icons and names on the national map of swisstopo, north up.
*/

type Position = [longitude: number, latitude: number];
interface Point {
  x: number;
  y: number;
}

const WIDTH = 1024;
const HEIGHT = 768;
/** Room between the places a picture is fitted to and its edge. */
const FIT_PADDING = 120;
const TILE_SIZE = 256;
const MAX_TILE_ZOOM = 19;
const TILE_TIMEOUT_MS = 8000;
const LABEL_FONT_SIZE = 13;
const MAX_LABEL_LENGTH = 40;
const TEXT_COLOR = '#2F3B33';

export const MIN_ZOOM = 8;
export const MAX_ZOOM = 19;
/** Close enough to tell neighbouring places apart. */
const PLACE_ZOOM = 17;

const TILE_LAYERS = {
  map: 'ch.swisstopo.pixelkarte-farbe',
  aerial: 'ch.swisstopo.swissimage',
} as const;

export type MapBackground = keyof typeof TILE_LAYERS;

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
  background: MapBackground;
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
  /** where its pin or the middle of the area is, in pixels from the top left */
  at: Point;
}

export interface CampMapPicture {
  jpeg: Buffer;
  width: number;
  height: number;
  centre: Position;
  zoom: number;
  /** what is inside the picture */
  places: DrawnPlace[];
  /** how much of the background could not be loaded */
  missingTiles: number;
}

/** A place the picture was asked for does not exist. */
export class UnknownPlaceError extends Error {
  override name = 'UnknownPlaceError';
}

interface MapPlace {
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

const toPlaces = (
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
  color: proposal.color ?? stored?.color ?? '78909c',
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

/** The Web Mercator position in pixels of the whole world at a zoom level of the app. */
const toWorld = ([longitude, latitude]: Position, zoom: number): Point => {
  const size = 2 * TILE_SIZE * 2 ** zoom;
  const sine = Math.sin((latitude * Math.PI) / 180);
  return {
    x: ((longitude + 180) / 360) * size,
    y: (0.5 - Math.log((1 + sine) / (1 - sine)) / (4 * Math.PI)) * size,
  };
};

const toPosition = ({ x, y }: Point, zoom: number): Position => {
  const size = 2 * TILE_SIZE * 2 ** zoom;
  return [
    (x / size) * 360 - 180,
    (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / size))) * 180) / Math.PI,
  ];
};

interface View {
  centre: Position;
  zoom: number;
}

/** The view that holds all of the positions, no closer than one place needs. */
export const fitView = (positions: readonly Position[]): View | undefined => {
  if (positions.length === 0) return undefined;
  const corners = positions.map((position) => toWorld(position, 0));
  const xs = corners.map(({ x }) => x);
  const ys = corners.map(({ y }) => y);
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  const zoom = Math.log2(
    Math.min(
      (WIDTH - 2 * FIT_PADDING) / (right - left),
      (HEIGHT - 2 * FIT_PADDING) / (bottom - top),
    ),
  );
  return {
    centre: toPosition({ x: (left + right) / 2, y: (top + bottom) / 2 }, 0),
    zoom: Math.max(MIN_ZOOM, Math.min(PLACE_ZOOM, zoom)),
  };
};

/** What the map of the app shows when it opens. */
const openingView = (): View => {
  const [longitude = 0, latitude = 0] = environmentVariables.CAMP_MAP_INITIAL_MAP_CENTER.split(
    '/',
  ).map((degrees) => Number.parseFloat(degrees));
  return {
    centre: [longitude, latitude],
    // production skips the env validation, so this may be the raw string
    zoom: Number.parseFloat(String(environmentVariables.CAMP_MAP_INITIAL_ZOOM)),
  };
};

const loadTile = async (layer: string, zoom: number, x: number, y: number): Promise<Buffer> => {
  const response = await fetch(
    `https://wmts.geo.admin.ch/1.0.0/${layer}/default/current/3857/${zoom}/${x}/${y}.jpeg`,
    { signal: AbortSignal.timeout(TILE_TIMEOUT_MS) },
  );
  if (!response.ok) throw new Error(`The map tile answered with ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
};

/** The map behind the places. Tiles that do not load stay grey, the places are drawn anyway. */
const drawBackground = async (
  { centre, zoom }: View,
  background: MapBackground,
): Promise<{ image: Buffer; missingTiles: number }> => {
  // the app counts in tiles of 512 pixels, so its zoom is one below that of these
  const tileZoom = Math.min(MAX_TILE_ZOOM, Math.round(zoom + 1));
  const scale = 2 ** (zoom + 1 - tileZoom);
  const width = Math.ceil(WIDTH / scale);
  const height = Math.ceil(HEIGHT / scale);
  const middle = toWorld(centre, tileZoom - 1);
  const left = Math.round(middle.x - width / 2);
  const top = Math.round(middle.y - height / 2);

  const firstColumn = Math.floor(left / TILE_SIZE);
  const firstRow = Math.floor(top / TILE_SIZE);
  const columns = Math.floor((left + width - 1) / TILE_SIZE) - firstColumn + 1;
  const rows = Math.floor((top + height - 1) / TILE_SIZE) - firstRow + 1;
  const tiles = Array.from({ length: columns * rows }, (_, index) => ({
    column: index % columns,
    row: Math.floor(index / columns),
  }));
  const loaded = await Promise.allSettled(
    tiles.map(async ({ column, row }) => ({
      input: await loadTile(
        TILE_LAYERS[background],
        tileZoom,
        firstColumn + column,
        firstRow + row,
      ),
      left: column * TILE_SIZE,
      top: row * TILE_SIZE,
    })),
  );
  const images = loaded.flatMap((tile) => (tile.status === 'fulfilled' ? [tile.value] : []));

  const mosaic = await sharp({
    create: {
      width: columns * TILE_SIZE,
      height: rows * TILE_SIZE,
      channels: 3,
      background: '#e6e8e6',
    },
  })
    .composite(images)
    .png({ compressionLevel: 1 })
    .toBuffer();
  const image = await sharp(mosaic)
    .extract({
      left: left - firstColumn * TILE_SIZE,
      top: top - firstRow * TILE_SIZE,
      width,
      height,
    })
    .resize(WIDTH, HEIGHT, { fit: 'fill' })
    .png({ compressionLevel: 1 })
    .toBuffer();
  return { image, missingTiles: tiles.length - images.length };
};

const escapeMarkup = (text: string): string =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** A name as an image. The server has no fonts installed, so an SVG text would stay empty. */
const drawText = async (
  text: string,
  color: string,
): Promise<{ png: Buffer; width: number; height: number }> => {
  const short =
    text.length > MAX_LABEL_LENGTH ? `${text.slice(0, MAX_LABEL_LENGTH - 1).trimEnd()}…` : text;
  const { data, info } = await sharp({
    text: {
      text: `<span foreground="${color}">${escapeMarkup(short)}</span>`,
      font: `Montserrat ExtraBold ${LABEL_FONT_SIZE}`,
      fontfile: path.join(process.cwd(), 'public', 'fonts', 'Montserrat-ExtraBold.ttf'),
      dpi: 72,
      rgba: true,
    },
  })
    .png()
    .toBuffer({ resolveWithObject: true });
  return { png: data, width: info.width, height: info.height };
};

const isInside = ({ x, y }: Point): boolean => x >= 0 && y >= 0 && x <= WIDTH && y <= HEIGHT;

const labelOf = (place: MapPlace): string => {
  const house = houseOfArea(place);
  return place.quartier !== undefined && house !== undefined
    ? quartierMapLabel(place.quartier, house)
    : place.title;
};

const areaSvg = (place: MapPlace, corners: readonly Point[]): string => {
  const color = areaColorOf(place) ?? '#78909c';
  const points = corners.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const strength = houseOfArea(place) === undefined ? 0.2 : 0.3;
  const dashes = place.isProposed ? ' stroke-dasharray="8 5"' : '';
  // a white line under the dashes stands out on a meadow as well as on the map
  const casing = place.isProposed
    ? `<polygon points="${points}" fill="none" stroke="#ffffff" stroke-width="5" stroke-linejoin="round"/>`
    : '';
  return (
    `${casing}<polygon points="${points}" fill="${color}" fill-opacity="${strength}" ` +
    `stroke="${getMarkerLabelColor(color, 110)}" stroke-width="${place.isProposed ? 3 : 1.5}" ` +
    `stroke-linejoin="round"${dashes}/>`
  );
};

const pinSvg = (
  place: MapPlace,
  { x, y }: Point,
  { color, diameter }: { color: string; diameter: number },
): string => {
  const radius = diameter / 2;
  const iconSize = diameter * 0.56;
  const mark = place.isProposed
    ? `<circle cx="${x}" cy="${y}" r="${radius + 5}" fill="#ffffff"/>` +
      `<circle cx="${x}" cy="${y}" r="${radius + 5}" fill="none" stroke="${TEXT_COLOR}" stroke-width="2.5" stroke-dasharray="6 4"/>`
    : '';
  return (
    `${mark}<circle cx="${x}" cy="${y}" r="${radius}" fill="#ffffff" stroke="#141e18" stroke-opacity="0.25"/>` +
    `<circle cx="${x}" cy="${y}" r="${radius - 2.2}" fill="${color}"/>` +
    `<svg x="${x - iconSize / 2}" y="${y - iconSize / 2}" width="${iconSize}" height="${iconSize}" ` +
    `viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" ` +
    `stroke-linejoin="round">${annotationIconSvg(place.icon)}</svg>`
  );
};

/** The places and their names, as an SVG over the background. */
const drawPlaces = async (
  places: readonly MapPlace[],
  { centre, zoom }: View,
  { background, isFocused }: { background: MapBackground; isFocused: (place: MapPlace) => boolean },
): Promise<{ svg: string; drawn: DrawnPlace[] }> => {
  const middle = toWorld(centre, zoom);
  const toPixel = (position: Position): Point => {
    const { x, y } = toWorld(position, zoom);
    return { x: x - middle.x + WIDTH / 2, y: y - middle.y + HEIGHT / 2 };
  };
  const areas = places
    .filter(({ isArea }) => isArea)
    .map(({ positions, quartier }) => ({ geometry: { coordinates: positions }, quartier }));

  const shapes = places.flatMap((place) => {
    const corners = place.positions.map((position) => toPixel(position));
    const [first] = corners;
    if (first === undefined) return [];
    if (place.isArea) {
      const at = toPixel(centreOfArea(place.positions));
      const isVisible = isInside(at) || corners.some((corner) => isInside(corner));
      return isVisible ? [{ place, at, rank: 4, svg: areaSvg(place, corners) }] : [];
    }
    if (!isInside(first)) return [];
    const [coordinates = [0, 0]] = place.positions;
    const { tier, color } = pinOf(
      {
        icon: place.icon as CampMapAnnotationPoint['icon'],
        importance: place.importance,
        color: place.color,
        geometry: { coordinates },
      },
      areas,
    );
    const svg = pinSvg(place, first, { color, diameter: PIN_DIAMETER[tier] });
    return [{ place, at: first, rank: PIN_RANK[tier], svg }];
  });

  const named = await Promise.all(
    shapes
      .filter(({ place }) => place.hasLabel && labelOf(place) !== '')
      .toSorted(
        (one, other) =>
          Number(isFocused(other.place)) - Number(isFocused(one.place)) || one.rank - other.rank,
      )
      .map(async ({ place, at }) => ({
        id: place.id,
        point: at,
        ...(await drawText(labelOf(place), TEXT_COLOR)),
      })),
  );
  const offsets = placeLabels(named, { width: WIDTH, height: HEIGHT });
  const labels = named.flatMap(({ id, point, png, width, height }) => {
    const offset = offsets.get(id);
    if (offset === undefined) return [];
    return [
      `<image x="${Math.round(point.x + offset.x)}" y="${Math.round(point.y + offset.y)}" ` +
        `width="${width}" height="${height}" filter="url(#halo)" ` +
        `href="data:image/png;base64,${png.toString('base64')}"/>`,
    ];
  });

  const areaShapes = shapes.filter(({ place }) => place.isArea);
  // the most important pin lies on top
  const pinShapes = shapes
    .filter(({ place }) => !place.isArea)
    .toSorted((one, other) => other.rank - one.rank);
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">`,
    '<defs><filter id="halo" x="-20%" y="-50%" width="140%" height="200%">',
    '<feMorphology in="SourceAlpha" operator="dilate" radius="2" result="wide"/>',
    '<feFlood flood-color="#ffffff"/><feComposite in2="wide" operator="in" result="white"/>',
    '<feMerge><feMergeNode in="white"/><feMergeNode in="SourceGraphic"/></feMerge>',
    '</filter></defs>',
    // the national map is full of names and lines of its own
    ...(background === 'map'
      ? ['<rect width="100%" height="100%" fill="#ffffff" fill-opacity="0.4"/>']
      : []),
    ...[...areaShapes, ...pinShapes].map((shape) => shape.svg),
    ...labels,
    '</svg>',
  ].join('');

  return {
    svg,
    drawn: shapes.map(({ place, at }) => ({
      id: place.id,
      title: place.title,
      isArea: place.isArea,
      isProposed: place.isProposed,
      at: { x: Math.round(at.x), y: Math.round(at.y) },
    })),
  };
};

/**
 * Draws the camp map as a picture: every place at every zoom level, with proposed changes marked
 * by a dashed line.
 *
 * Reads the places like the app does for everybody, so the caller checks who is asking.
 *
 * @throws UnknownPlaceError for a place id that is not on the map
 */
export const renderCampMap = async (
  payload: Payload,
  { locale, background, placeIds, proposed, centre, zoom }: CampMapPictureOptions,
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

  const fitted =
    fitView(shown.filter((place) => isFocused(place)).flatMap(({ positions }) => positions)) ??
    openingView();
  const view: View =
    centre === undefined
      ? { ...fitted, zoom: zoom ?? fitted.zoom }
      : { centre, zoom: zoom ?? PLACE_ZOOM };

  const [{ image, missingTiles }, { svg, drawn }] = await Promise.all([
    drawBackground(view, background),
    drawPlaces(shown, view, { background, isFocused }),
  ]);
  const jpeg = await sharp(image)
    .composite([{ input: Buffer.from(svg) }])
    .jpeg({ quality: 82 })
    .toBuffer();
  return { jpeg, width: WIDTH, height: HEIGHT, ...view, places: drawn, missingTiles };
};
