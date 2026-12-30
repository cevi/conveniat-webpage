import type { Point, Position } from '@/features/map/picture/projection';
import { worldSize } from '@/features/map/picture/projection';

/*
The Swiss coordinates (LV95, EPSG:2056) and the tiles swisstopo cuts its own maps into. A map in
these coordinates has north at the top.
*/

/** Meters around the Earth at the equator. */
const EQUATOR = 40_075_016.686;

export const TILE_SIZE = 256;

/** Switzerland in the grid of swisstopo, in meters. The tiles count from its top left corner. */
const GRID = { west: 2_420_000, north: 1_350_000, east: 2_900_000, south: 1_030_000 } as const;

export const GRID_ORIGIN: readonly [east: number, north: number] = [GRID.west, GRID.north];

/** The zoom levels of the grid that show a camp, in meters per pixel. */
export const RESOLUTIONS = [20, 10, 5, 2.5, 2, 1, 0.5, 0.25, 0.1] as const;

export type Resolution = (typeof RESOLUTIONS)[number];

/**
 * From GPS to Swiss coordinates, with the approximation swisstopo publishes, which is good to
 * about a meter.
 */
export const toLv95 = ([longitude, latitude]: Position): [east: number, north: number] => {
  // from Bern, in units of 10000 arc seconds
  const x = (longitude * 3600 - 26_782.5) / 10_000;
  const y = (latitude * 3600 - 169_028.66) / 10_000;
  return [
    2_600_072.37 + 211_455.93 * x - 10_938.51 * x * y - 0.36 * x * y ** 2 - 44.54 * x ** 3,
    1_200_147.07 +
      308_807.95 * y +
      3745.25 * x ** 2 +
      76.63 * y ** 2 -
      194.56 * x ** 2 * y +
      119.79 * y ** 3,
  ];
};

/** From Swiss coordinates to the pixel of the grid at a resolution. */
export const lv95ToGridPixel = (
  [east, north]: readonly [east: number, north: number],
  resolution: number,
): Point => ({ x: (east - GRID.west) / resolution, y: (GRID.north - north) / resolution });

/** From a position to the pixel of the grid at a resolution. */
export const toGridPixel = (position: Position, resolution: number): Point =>
  lv95ToGridPixel(toLv95(position), resolution);

/** How many tiles the whole grid has at a resolution. */
export const gridSize = (resolution: Resolution): { columns: number; rows: number } => ({
  columns: Math.ceil((GRID.east - GRID.west) / resolution / TILE_SIZE),
  rows: Math.ceil((GRID.north - GRID.south) / resolution / TILE_SIZE),
});

/** The zoom level of MapLibre that shows a place as large as a resolution does. */
export const zoomOf = (resolution: number, latitude: number): number =>
  Math.log2((EQUATOR * Math.cos((latitude * Math.PI) / 180)) / (worldSize(0) * resolution));
