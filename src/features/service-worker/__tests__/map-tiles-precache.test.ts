import type { FeatureOfflineConfig } from '@/features/service-worker/offline-support/offline-registry';

const register = jest.fn<void, [string, FeatureOfflineConfig]>();

jest.mock('serwist', () => ({ CacheFirst: jest.fn(), ExpirationPlugin: jest.fn() }));
jest.mock('@/features/service-worker/offline-support/offline-registry', () => ({
  offlineRegistry: { register },
}));

type TileLayer = 'base' | 'relief';

/** The position of a coordinate on the Web Mercator tile grid; the integer part names the tile. */
const tilePositionOf = (
  [longitude, latitude]: [number, number],
  zoom: number,
): { x: number; y: number } => {
  const tilesPerAxis = 2 ** zoom;
  const latitudeInRadians = (latitude * Math.PI) / 180;
  return {
    x: ((longitude + 180) / 360) * tilesPerAxis,
    y: ((1 - Math.asinh(Math.tan(latitudeInRadians)) / Math.PI) / 2) * tilesPerAxis,
  };
};

const tileBlock = (
  zoom: number,
  [firstX, lastX]: [number, number],
  [firstY, lastY]: [number, number],
): string[] => {
  const tiles: string[] = [];
  for (let x = firstX; x <= lastX; x++) {
    for (let y = firstY; y <= lastY; y++) tiles.push(`${zoom}/${x}/${y}`);
  }
  return tiles;
};

/** The tile of the campsite and all eight around it. */
const surroundingTiles = (campsite: [number, number], zoom: number): string[] => {
  const position = tilePositionOf(campsite, zoom);
  const [x, y] = [Math.floor(position.x), Math.floor(position.y)];
  return tileBlock(zoom, [x - 1, x + 1], [y - 1, y + 1]);
};

/** The tile of the campsite and the three it is closest to, half a tile in every direction. */
const nearestTiles = (campsite: [number, number], zoom: number): string[] => {
  const position = tilePositionOf(campsite, zoom);
  const [x, y] = [Math.floor(position.x - 0.5), Math.floor(position.y - 0.5)];
  return tileBlock(zoom, [x, x + 1], [y, y + 1]);
};

const loadPrecachedUrls = async (origin: string): Promise<string[]> => {
  // the module picks its campsite from the worker's origin when it loads
  Object.defineProperty(globalThis, 'self', {
    value: { location: { origin } },
    configurable: true,
  });
  jest.resetModules();
  register.mockClear();
  const { registerMapOfflineSupport } =
    await import('@/features/service-worker/offline-support/map-viewer');
  registerMapOfflineSupport();
  return register.mock.calls[0]?.[1].precacheAssets ?? [];
};

const tilesOf = (urls: string[], layer: TileLayer): string[] =>
  urls.flatMap(
    (url) =>
      new RegExp(String.raw`/ch\.swisstopo\.${layer}\.vt/v1\.0\.0/(\d+/\d+/\d+)\.pbf$`).exec(
        url,
      )?.[1] ?? [],
  );

const missingFrom = (tiles: string[], expected: string[]): string[] =>
  expected.filter((tile) => !tiles.includes(tile));

describe.each<{ deployment: string; origin: string; campsite: [number, number] }>([
  {
    deployment: 'conveniat27',
    origin: 'https://conveniat27.ch',
    campsite: [8.301_211, 46.502_822],
  },
  { deployment: 'konekta', origin: 'https://konekta.ch', campsite: [8.671_077, 47.597_116] },
])('offline map tiles of $deployment', ({ origin, campsite }) => {
  let urls: string[];

  beforeAll(async () => {
    urls = await loadPrecachedUrls(origin);
  });

  afterAll(() => {
    Reflect.deleteProperty(globalThis, 'self');
  });

  it('has the base tile of the campsite at every zoom level from 3 to 14', () => {
    const expected = Array.from({ length: 12 }, (_, index) => index + 3).map((zoom) => {
      const { x, y } = tilePositionOf(campsite, zoom);
      return `${zoom}/${Math.floor(x)}/${Math.floor(y)}`;
    });

    expect(missingFrom(tilesOf(urls, 'base'), expected)).toEqual([]);
  });

  it.each<TileLayer>(['base', 'relief'])('has the %s tiles around the campsite', (layer) => {
    const expected = [
      ...nearestTiles(campsite, 12),
      ...surroundingTiles(campsite, 13),
      ...surroundingTiles(campsite, 14),
    ];

    expect(missingFrom(tilesOf(urls, layer), expected)).toEqual([]);
  });

  it.each<TileLayer>(['base', 'relief'])('has no hole in the %s tiles of a zoom level', (layer) => {
    const tiles = tilesOf(urls, layer);

    for (const zoom of [12, 13, 14]) {
      const ofZoom = tiles
        .map((tile) => tile.split('/').map(Number) as [number, number, number])
        .filter(([tileZoom]) => tileZoom === zoom);
      const xs = ofZoom.map((tile) => tile[1]);
      const ys = ofZoom.map((tile) => tile[2]);
      const block = tileBlock(
        zoom,
        [Math.min(...xs), Math.max(...xs)],
        [Math.min(...ys), Math.max(...ys)],
      );

      expect(missingFrom(tiles, block)).toEqual([]);
    }
  });
});
