import type { Point, Position, Projection } from '@/features/map/picture/projection';
import { worldSize } from '@/features/map/picture/projection';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';

/** Something on the map, with its shape in pixels of the picture. */
export interface MapFeature {
  /** as in vector tiles: a point, a line or a polygon */
  type: 1 | 2 | 3;
  properties: Record<string, unknown>;
  shape: () => Point[][];
}

/** A part of a source: a tile, or all there is of a source without tiles. */
export interface SourcePart {
  /** the outline of the tile. Its lines go on a little outside of it, and again in the next tile. */
  outline?: Point[];
  featuresOf: (sourceLayer: string | undefined) => MapFeature[];
}

const TIMEOUT_MS = 8000;

/** The server of the map's ground answered, and not with the file. */
export class MapFileError extends Error {
  override name = 'MapFileError';

  constructor(readonly status: number) {
    super(`The map file answered with ${status}`);
  }
}

/** Loads a file of the map's ground, which has to be there soon or not at all. */
export const fetchMapFile = async (url: string): Promise<ArrayBuffer> => {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new MapFileError(response.status);
  return response.arrayBuffer();
};

const isInTile = ({ x, y }: Point, extent: number): boolean =>
  x >= 0 && y >= 0 && x < extent && y < extent;

const readTile = (
  data: ArrayBuffer,
  { column, row, count }: { column: number; row: number; count: number },
  { fromUnit }: Projection,
): SourcePart['featuresOf'] => {
  const { layers } = new VectorTile(new PbfReader(data));
  return (sourceLayer) => {
    const layer = layers[sourceLayer ?? ''];
    if (layer === undefined) return [];
    return Array.from({ length: layer.length }, (_, index) => {
      const feature = layer.feature(index);
      const { type, properties, extent } = feature;
      return {
        type: type as MapFeature['type'],
        properties,
        shape: (): Point[][] =>
          feature
            .loadGeometry()
            // the next tile has the points outside of this one as its own
            .map((points) => (type === 1 ? points.filter((p) => isInTile(p, extent)) : points))
            .map((points) =>
              points.map(({ x, y }) =>
                fromUnit({ x: (column + x / extent) / count, y: (row + y / extent) / count }),
              ),
            ),
      };
    });
  };
};

/**
 * Loads the tiles of a vector source that are in the picture.
 * @returns the tiles, and how many of them did not load
 */
export const loadVectorSource = async (
  descriptionUrl: string,
  zoom: number,
  projection: Projection,
): Promise<{ parts: SourcePart[]; missing: number }> => {
  let description: { tiles: string[]; maxzoom?: number };
  try {
    const file = await fetchMapFile(descriptionUrl);
    description = JSON.parse(new TextDecoder().decode(file)) as typeof description;
  } catch {
    return { parts: [], missing: 1 };
  }
  const [template = ''] = description.tiles;
  const tileZoom = Math.min(description.maxzoom ?? 22, Math.floor(zoom));
  const count = worldSize(tileZoom) / worldSize(0);
  const columns = projection.corners.map(({ x }) => Math.floor(x * count));
  const rows = projection.corners.map(({ y }) => Math.floor(y * count));
  const [firstColumn, firstRow] = [Math.min(...columns), Math.min(...rows)];
  const width = Math.max(...columns) - firstColumn + 1;
  const height = Math.max(...rows) - firstRow + 1;

  const tiles = await Promise.allSettled(
    Array.from({ length: width * height }, async (_, index) => {
      const column = firstColumn + (index % width);
      const row = firstRow + Math.floor(index / width);
      const data = await fetchMapFile(
        template
          .replace('{z}', String(tileZoom))
          .replace('{x}', String(column))
          .replace('{y}', String(row)),
      );
      const corner = (x: number, y: number): Point =>
        projection.fromUnit({ x: (column + x) / count, y: (row + y) / count });
      return {
        outline: [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)],
        featuresOf: readTile(data, { column, row, count }, projection),
      };
    }),
  );
  const parts = tiles.flatMap((tile) => (tile.status === 'fulfilled' ? [tile.value] : []));
  return { parts, missing: tiles.length - parts.length };
};

const TYPES = { Point: 1, Polygon: 3 } as const;

/** The features of a GeoJSON source, as the app gives them to its map. */
export const toSourcePart = (
  features: readonly GeoJSON.Feature<GeoJSON.Point | GeoJSON.Polygon>[],
  { toPixel }: Pick<Projection, 'toPixel'>,
): SourcePart => {
  const all = features.map(({ geometry, properties }) => ({
    type: TYPES[geometry.type],
    properties: properties ?? {},
    shape: (): Point[][] =>
      (geometry.type === 'Point' ? [[geometry.coordinates]] : geometry.coordinates).map((points) =>
        points.map((position) => toPixel(position as Position)),
      ),
  }));
  return { featuresOf: () => all };
};
