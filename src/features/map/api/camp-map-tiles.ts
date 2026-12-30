import { deploymentId } from '@/config/deployment-id';
import type { MapAnnotations } from '@/features/map/api/load-map-annotations';
import { loadMapAnnotations } from '@/features/map/api/load-map-annotations';
import type { MapPlace } from '@/features/map/api/render-camp-map';
import {
  drawingOf,
  loadGroundStyle,
  openingView,
  toArea,
  toPlaces,
} from '@/features/map/api/render-camp-map';
import { BADGE_DEFINITIONS } from '@/features/map/picture/badge-images';
import type { LaidOutLayers, MapImage } from '@/features/map/picture/draw-layers';
import {
  drawTransparent,
  idsAt,
  joinPictures,
  layersWithin,
  layOutLayers,
} from '@/features/map/picture/draw-layers';
import { toSourcePart } from '@/features/map/picture/map-features';
import type { Point, Position, Size } from '@/features/map/picture/projection';
import type { Resolution } from '@/features/map/picture/swiss-grid';
import { TILE_SIZE, toGridPixel, zoomOf } from '@/features/map/picture/swiss-grid';
import type { Locale } from '@/types/types';
import { createLogger } from '@/utils/server-logger';
import config from '@payload-config';
import { createHash } from 'node:crypto';
import { getPayload } from 'payload';

/*
The places of the camp map in Swiss coordinates, as tiles or as one picture, to lay over any other
map. They look like in the app and have nothing of its ground. Names and pins get their room once per
resolution for the whole camp, so the ones on the edge of a tile go on in the next one, and stay
where they are when a map is moved.
*/

/** How far from the middle of the camp there are tiles, in degrees. About two kilometers. */
const REACH = { longitude: 0.026, latitude: 0.018 } as const;

/**
 * How much larger the names are than in the app, whose sizes are made for a phone. The names of
 * swisstopo's maps, next to which these stand, are larger.
 */
const TEXT_SCALE = 1.25;

const logger = createLogger('map:tiles');

/** How long the places are taken as they are before they are read again. */
const MAX_AGE_MS = 30_000;

/** How long to wait with another try after the fonts did not load. */
const FONTS_RETRY_MS = 10_000;

/** How many resolutions stay laid out. A map can ask for a picture at any. */
const MAX_LAYOUTS = 40;

/** A picture is drawn in blocks of this size, so its empty parts take neither memory nor time. */
const BLOCK_SIZE = 512;

/** The corners of the area that has tiles. */
export const tiledArea = (): { southWest: Position; northEast: Position } => {
  const [longitude, latitude] = openingView().centre;
  return {
    southWest: [longitude - REACH.longitude, latitude - REACH.latitude],
    northEast: [longitude + REACH.longitude, latitude + REACH.latitude],
  };
};

export interface TileRange {
  firstColumn: number;
  lastColumn: number;
  firstRow: number;
  lastRow: number;
}

/** The tiles there are at a resolution. */
export const tileRange = (resolution: Resolution): TileRange => {
  const { southWest, northEast } = tiledArea();
  const corners = [
    southWest,
    northEast,
    [southWest[0], northEast[1]],
    [northEast[0], southWest[1]],
  ];
  const tiles = corners.map((corner) => {
    const { x, y } = toGridPixel(corner as Position, resolution);
    return { column: Math.floor(x / TILE_SIZE), row: Math.floor(y / TILE_SIZE) };
  });
  const columns = tiles.map(({ column }) => column);
  const rows = tiles.map(({ row }) => row);
  return {
    firstColumn: Math.min(...columns),
    lastColumn: Math.max(...columns),
    firstRow: Math.min(...rows),
    lastRow: Math.max(...rows),
  };
};

interface DrawnTile {
  png: Buffer;
  /** false if it may lack names, because their fonts did not load */
  isComplete: boolean;
}

export interface CampMapTiles {
  /** changes with everything a tile shows, so a tile of one version never changes */
  version: string;
  drawTile: (tile: { resolution: Resolution; column: number; row: number }) => Promise<DrawnTile>;
  /** Draws a part of the map, `x` and `y` being pixels of the grid at the resolution. */
  drawPicture: (part: Point & Size, resolution: number) => Promise<DrawnTile>;
  /** The `id` of the places at a pixel of the grid, see {@link idsAt}. */
  findPlaces: (at: Point, resolution: number) => Promise<string[]>;
}

/** The camp map as it is now, with all that the app says about its places. */
export interface CampMap extends CampMapTiles {
  annotations: MapAnnotations;
}

const layOut = async (
  places: readonly MapPlace[],
  resolution: number,
  zoom: number,
): Promise<LaidOutLayers> => {
  const images = new Map<string, MapImage>();
  const { layers, sources } = drawingOf(places, {
    allAreas: places.filter(({ isArea }) => isArea).map((place) => toArea(place)),
    images,
    isMuted: false,
    isAlwaysShown: false,
  });
  const toPixel = (position: Position): ReturnType<typeof toGridPixel> =>
    toGridPixel(position, resolution);
  const { glyphs } = await loadGroundStyle();
  return layOutLayers({
    layers,
    sources: Object.fromEntries(
      Object.entries(sources).map(([id, features]) => [id, [toSourcePart(features, { toPixel })]]),
    ),
    images,
    glyphs: String(glyphs),
    zoom,
    textScale: TEXT_SCALE,
  });
};

const createTiles = (version: string, places: readonly MapPlace[]): CampMapTiles => {
  const latitude = openingView().centre[1];
  const layouts = new Map<number, { layout: ReturnType<typeof layOut>; retryAt: number }>();
  let emptyTile: Buffer | undefined;

  const layoutAt = (resolution: number, zoom: number): ReturnType<typeof layOut> => {
    const known = layouts.get(resolution);
    if (known !== undefined && Date.now() < known.retryAt) return known.layout;
    const entry = { layout: layOut(places, resolution, zoom), retryAt: Infinity };
    layouts.set(resolution, entry);
    const [oldest] = layouts.keys();
    if (layouts.size > MAX_LAYOUTS && oldest !== undefined) layouts.delete(oldest);
    const retryLater = (reason: Record<string, unknown>): void => {
      entry.retryAt = Date.now() + FONTS_RETRY_MS;
      logger.warn('Laid out the camp map without all of its names', {
        ...reason,
        'map.resolution': resolution,
      });
    };
    entry.layout.then(
      ({ missing }) => {
        if (missing > 0) retryLater({ 'map.missing_files': missing });
      },
      (error: unknown) => retryLater({ error }),
    );
    return entry.layout;
  };

  return {
    version,
    drawTile: async ({ resolution, column, row }): Promise<DrawnTile> => {
      const zoom = zoomOf(resolution, latitude);
      const part = {
        x: column * TILE_SIZE,
        y: row * TILE_SIZE,
        width: TILE_SIZE,
        height: TILE_SIZE,
      };
      const { layers: all, missing } = await layoutAt(resolution, zoom);
      const isComplete = missing === 0;
      const layers = layersWithin(all, part);
      const options = { definitions: BADGE_DEFINITIONS, zoom, part };
      if (layers.length > 0) {
        return { png: await drawTransparent(layers, options), isComplete };
      }
      emptyTile ??= await drawTransparent([], options);
      return { png: emptyTile, isComplete };
    },
    drawPicture: async ({ x, y, width, height }, resolution): Promise<DrawnTile> => {
      const zoom = zoomOf(resolution, latitude);
      const { layers: all, missing } = await layoutAt(resolution, zoom);
      const blocks: Parameters<typeof joinPictures>[0][number][] = [];
      for (let top = 0; top < height; top += BLOCK_SIZE) {
        for (let left = 0; left < width; left += BLOCK_SIZE) {
          const part = {
            x: x + left,
            y: y + top,
            width: Math.min(BLOCK_SIZE, width - left),
            height: Math.min(BLOCK_SIZE, height - top),
          };
          const layers = layersWithin(all, part);
          if (layers.length === 0) continue;
          const options = { definitions: BADGE_DEFINITIONS, zoom, part };
          blocks.push({ input: await drawTransparent(layers, options), left, top });
        }
      }
      const png = await joinPictures(blocks, { width, height });
      return { png, isComplete: missing === 0 };
    },
    findPlaces: async (at, resolution): Promise<string[]> => {
      const { layers } = await layoutAt(resolution, zoomOf(resolution, latitude));
      return idsAt(layers, at);
    },
  };
};

const loadTiles = async (locale: Locale, previous: CampMap | undefined): Promise<CampMap> => {
  const payload = await getPayload({ config });
  const annotations = await loadMapAnnotations(payload, locale);
  const { campMapAnnotationPoints, campMapAnnotationPolygons } = annotations;
  const places = toPlaces(campMapAnnotationPoints, campMapAnnotationPolygons).filter(
    ({ isHidden }) => !isHidden,
  );
  // another build may draw the same places differently
  const version = createHash('sha256')
    .update(JSON.stringify([deploymentId, places]))
    .digest('hex')
    .slice(0, 16);
  const tiles = previous?.version === version ? previous : createTiles(version, places);
  return { ...tiles, annotations };
};

interface Entry {
  loadedAt: number;
  tiles: Promise<CampMap>;
}

const entries = new Map<Locale, Entry>();

/**
 * The tiles of the places as they are now, or were half a minute ago. While the places cannot be
 * read, the last ones stay.
 */
export const getCampMapTiles = async (locale: Locale): Promise<CampMap> => {
  const known = entries.get(locale);
  if (known !== undefined && Date.now() - known.loadedAt < MAX_AGE_MS) return known.tiles;

  const load = async (): Promise<CampMap> => {
    const previous = await known?.tiles.catch((): undefined => undefined);
    try {
      return await loadTiles(locale, previous);
    } catch (error) {
      if (previous === undefined) throw error;
      logger.warn('Kept the tiles of the camp map, its places could not be read', { error });
      return previous;
    }
  };
  const entry: Entry = { loadedAt: Date.now(), tiles: load() };
  entries.set(locale, entry);
  entry.tiles.catch(() => {
    if (entries.get(locale) === entry) entries.delete(locale);
  });
  return entry.tiles;
};
