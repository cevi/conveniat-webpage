import { deploymentId } from '@/config/deployment-id';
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
import { drawTransparent, layersWithin, layOutLayers } from '@/features/map/picture/draw-layers';
import { toSourcePart } from '@/features/map/picture/map-features';
import type { Position } from '@/features/map/picture/projection';
import type { Resolution } from '@/features/map/picture/swiss-grid';
import { TILE_SIZE, toGridPixel, zoomOf } from '@/features/map/picture/swiss-grid';
import type { Locale } from '@/types/types';
import { createLogger } from '@/utils/server-logger';
import config from '@payload-config';
import { createHash } from 'node:crypto';
import { getPayload } from 'payload';

/*
The places of the camp map as tiles in Swiss coordinates, to lay over any other map. They look like
in the app and have nothing of its ground. Names and pins get their room once per resolution for the
whole camp, so the ones on the edge of a tile go on in the next one.
*/

/** How far from the middle of the camp there are tiles, in degrees. About two kilometers. */
const REACH = { longitude: 0.026, latitude: 0.018 } as const;

const logger = createLogger('map:tiles');

/** How long the places are taken as they are before they are read again. */
const MAX_AGE_MS = 30_000;

/** How long to wait with another try after the fonts did not load. */
export const FONTS_RETRY_MS = 10_000;

/** The fonts of the names could not be loaded, so a tile would lack them. */
export class MissingFontsError extends Error {
  override name = 'MissingFontsError';
}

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

export interface CampMapTiles {
  /** changes with everything a tile shows, so a tile of one version never changes */
  version: string;
  drawTile: (tile: { resolution: Resolution; column: number; row: number }) => Promise<Buffer>;
}

const layOut = async (
  places: readonly MapPlace[],
  resolution: Resolution,
  zoom: number,
): Promise<LaidOutLayers['layers']> => {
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
  const laidOut = await layOutLayers({
    layers,
    sources: Object.fromEntries(
      Object.entries(sources).map(([id, features]) => [id, [toSourcePart(features, { toPixel })]]),
    ),
    images,
    glyphs: String(glyphs),
    zoom,
  });
  if (laidOut.missing > 0) throw new MissingFontsError(`${laidOut.missing} files did not load`);
  return laidOut.layers;
};

const createTiles = (version: string, places: readonly MapPlace[]): CampMapTiles => {
  const latitude = openingView().centre[1];
  const layouts = new Map<Resolution, { layout: ReturnType<typeof layOut>; retryAt?: number }>();
  let emptyTile: Buffer | undefined;

  const layoutAt = (resolution: Resolution, zoom: number): ReturnType<typeof layOut> => {
    const known = layouts.get(resolution);
    if (known !== undefined && Date.now() < (known.retryAt ?? Infinity)) return known.layout;
    const layout = layOut(places, resolution, zoom);
    layouts.set(resolution, { layout });
    layout.catch((error: unknown) => {
      layouts.set(resolution, { layout, retryAt: Date.now() + FONTS_RETRY_MS });
      logger.warn('Laid out no tiles of the camp map', { error, 'map.resolution': resolution });
    });
    return layout;
  };

  return {
    version,
    drawTile: async ({ resolution, column, row }): Promise<Buffer> => {
      const zoom = zoomOf(resolution, latitude);
      const part = {
        x: column * TILE_SIZE,
        y: row * TILE_SIZE,
        width: TILE_SIZE,
        height: TILE_SIZE,
      };
      const layers = layersWithin(await layoutAt(resolution, zoom), part);
      const options = { definitions: BADGE_DEFINITIONS, zoom, part };
      if (layers.length > 0) return drawTransparent(layers, options);
      emptyTile ??= await drawTransparent([], options);
      return emptyTile;
    },
  };
};

const loadTiles = async (
  locale: Locale,
  previous: CampMapTiles | undefined,
): Promise<CampMapTiles> => {
  const payload = await getPayload({ config });
  const { campMapAnnotationPoints, campMapAnnotationPolygons } = await loadMapAnnotations(
    payload,
    locale,
  );
  const places = toPlaces(campMapAnnotationPoints, campMapAnnotationPolygons).filter(
    ({ isHidden }) => !isHidden,
  );
  // another build may draw the same places differently
  const version = createHash('sha256')
    .update(JSON.stringify([deploymentId, places]))
    .digest('hex')
    .slice(0, 16);
  return previous?.version === version ? previous : createTiles(version, places);
};

interface Entry {
  loadedAt: number;
  tiles: Promise<CampMapTiles>;
}

const entries = new Map<Locale, Entry>();

/**
 * The tiles of the places as they are now, or were half a minute ago. While the places cannot be
 * read, the last ones stay.
 */
export const getCampMapTiles = async (locale: Locale): Promise<CampMapTiles> => {
  const known = entries.get(locale);
  if (known !== undefined && Date.now() - known.loadedAt < MAX_AGE_MS) return known.tiles;

  const load = async (): Promise<CampMapTiles> => {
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
