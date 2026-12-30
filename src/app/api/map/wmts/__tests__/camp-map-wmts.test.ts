/**
 * @jest-environment node
 */

jest.mock('server-only', () => ({}));
jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('payload', () => ({ getPayload: jest.fn().mockResolvedValue({}) }));
const mockEnvironment = {
  FEATURE_ENABLE_CAMP_MAP_WMTS: true,
  APP_HOST_URL: 'https://camp.example',
  CAMP_MAP_INITIAL_MAP_CENTER: '8.30155/46.50169',
  CAMP_MAP_INITIAL_ZOOM: '14.7',
};
jest.mock('@/config/environment-variables', () => ({
  get environmentVariables(): unknown {
    return mockEnvironment;
  },
}));
jest.mock('@/config/deployment-id', () => ({ deploymentId: 'build' }));
const loadMapAnnotations = jest.fn();
jest.mock('@/features/map/api/load-map-annotations', () => ({
  loadMapAnnotations: (...parameters: unknown[]): unknown =>
    loadMapAnnotations(...parameters) as unknown,
}));

import { GET as getTile } from '@/app/api/map/wmts/[locale]/[version]/[matrix]/[column]/[row]/route';
import { GET as getCapabilities } from '@/app/api/map/wmts/route';
import { toGridPixel } from '@/features/map/picture/swiss-grid';
import sharp from 'sharp';

const CENTRE: [number, number] = [8.301_55, 46.501_69];
const TILE = 256;
const RESOLUTION = 0.5;

const marker = (id: string, coordinates: [number, number], more: object = {}): object => ({
  id,
  title: id,
  geometry: { coordinates },
  color: '#16a672',
  icon: 'Tent',
  importance: 'high',
  ...more,
});

const showPlaces = (points: object[], polygons: object[] = []): void => {
  loadMapAnnotations.mockResolvedValue({
    campMapAnnotationPoints: points,
    campMapAnnotationPolygons: polygons,
  });
};

const readCapabilities = async (query = ''): Promise<string> => {
  const response = await getCapabilities(new Request(`https://camp.example/api/map/wmts${query}`));
  expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
  return response.text();
};

const currentVersion = async (): Promise<string> => {
  const capabilities = await readCapabilities();
  const template = /wmts\/de\/(\w+)\/\{TileMatrix\}\/\{TileCol\}\/\{TileRow\}\.png/;
  return template.exec(capabilities)?.[1] ?? '';
};

const tileOf = (position: [number, number]): { column: number; row: number } => {
  const { x, y } = toGridPixel(position, RESOLUTION);
  return { column: Math.floor(x / TILE), row: Math.floor(y / TILE) };
};

const fetchTile = async (
  version: string,
  { column, row }: { column: number | string; row: number | string },
  matrix = String(RESOLUTION),
): Promise<Response> =>
  getTile(new Request('https://camp.example'), {
    params: Promise.resolve({
      locale: 'de',
      version,
      matrix,
      column: String(column),
      row: `${row}.png`,
    }),
  });

/** The RGBA value of a pixel of a tile. */
const readPixels = async (response: Response): Promise<(x: number, y: number) => number[]> => {
  const png = Buffer.from(await response.arrayBuffer());
  // eslint-disable-next-line @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access -- ESLint cannot resolve sharp's types
  const pixels = (await sharp(png).ensureAlpha().raw().toBuffer()) as Buffer;
  return (x, y) => [...pixels.subarray((y * TILE + x) * 4, (y * TILE + x) * 4 + 4)];
};

let now = Date.now();

beforeEach(() => {
  // every test reads the places anew
  now += 60_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  // the files of the fonts are there and hold no letters, so there are only shapes
  jest.spyOn(globalThis, 'fetch').mockImplementation(() => Promise.resolve(new Response('')));
  mockEnvironment.FEATURE_ENABLE_CAMP_MAP_WMTS = true;
  showPlaces([marker('stage', CENTRE)]);
});

afterEach(() => jest.restoreAllMocks());

it('does not exist where it is switched off', async () => {
  const version = await currentVersion();
  mockEnvironment.FEATURE_ENABLE_CAMP_MAP_WMTS = false;
  const capabilities = await getCapabilities(new Request('https://camp.example/api/map/wmts'));
  expect(capabilities.status).toBe(404);
  const tile = await fetchTile(version, tileOf(CENTRE));
  expect(tile.status).toBe(404);
});

it('describes itself in the language it is asked for', async () => {
  expect(await readCapabilities('?SERVICE=WMTS&REQUEST=GetCapabilities&lang=fr')).toContain(
    'Terrain de camp',
  );
  expect(await readCapabilities('?lang=it')).toContain('conveniat27 Lagerplatz');
});

it('draws a pin where it is, on nothing', async () => {
  const response = await fetchTile(await currentVersion(), tileOf(CENTRE));
  expect(response.status).toBe(200);
  expect(response.headers.get('Cache-Control')).toBe('public, max-age=86400');
  const pixelAt = await readPixels(response);
  const { x, y } = toGridPixel(CENTRE, RESOLUTION);
  const [left, top] = [Math.floor(x % TILE), Math.floor(y % TILE)];
  expect(pixelAt(left, top)[3]).toBe(255);
  // away from the pin the map below stays visible
  expect(pixelAt((left + 100) % TILE, top)[3]).toBe(0);
});

it('goes on with an area in the next tile', async () => {
  const { column, row } = tileOf(CENTRE);
  showPlaces(
    [],
    [
      {
        ...marker('meadow', CENTRE),
        geometry: {
          coordinates: [
            [8.299, 46.5],
            [8.304, 46.5],
            [8.304, 46.5035],
            [8.299, 46.5035],
          ],
        },
      },
    ],
  );
  const version = await currentVersion();
  const pixelAt = await readPixels(await fetchTile(version, { column, row }));
  const nextPixelAt = await readPixels(await fetchTile(version, { column: column + 1, row }));
  const atEdge = pixelAt(TILE - 1, 100);
  expect(atEdge[3]).toBeGreaterThan(0);
  expect(nextPixelAt(0, 100)).toStrictEqual(atEdge);
});

it('leaves out a place that is hidden on the map', async () => {
  showPlaces([marker('secret', CENTRE, { hiddenOnDefaultMap: true })]);
  const pixelAt = await readPixels(await fetchTile(await currentVersion(), tileOf(CENTRE)));
  const { x, y } = toGridPixel(CENTRE, RESOLUTION);
  expect(pixelAt(Math.floor(x % TILE), Math.floor(y % TILE))[3]).toBe(0);
});

it('leads from an outdated tile to the current one once a place has moved', async () => {
  const before = await currentVersion();
  showPlaces([marker('stage', [8.303, 46.5])]);
  now += 60_000;
  const after = await currentVersion();
  expect(after).not.toBe(before);

  const { column, row } = tileOf(CENTRE);
  const response = await fetchTile(before, { column, row });
  expect(response.status).toBe(307);
  expect(response.headers.get('Location')).toBe(`/api/map/wmts/de/latest/0.5/${column}/${row}.png`);
  expect(response.headers.get('Cache-Control')).toBe('no-store');

  // draws, whatever version a replica is at, so no two of them can send a request back and forth
  const latest = await fetchTile('latest', { column, row });
  expect(latest.status).toBe(200);
  expect(latest.headers.get('Cache-Control')).toBe('public, max-age=60');
});

it('keeps the last places while they cannot be read', async () => {
  const before = await currentVersion();
  loadMapAnnotations.mockRejectedValue(new Error('no database'));
  now += 60_000;
  expect(await currentVersion()).toBe(before);
});

it('has the same address as long as nothing on the map changes', async () => {
  const before = await currentVersion();
  now += 60_000;
  expect(await currentVersion()).toBe(before);
});

it('refuses tiles that do not exist, and other spellings of one that does', async () => {
  const version = await currentVersion();
  const { column, row } = tileOf(CENTRE);
  const refused = await Promise.all([
    fetchTile(version, { column: column + 1000, row }),
    fetchTile(version, { column: `0${column}`, row }),
    fetchTile(version, { column: '-1', row }),
    fetchTile(version, { column, row }, '3'),
  ]);
  expect(refused.map(({ status }) => status)).toStrictEqual([404, 404, 404, 404]);
});

// each of these has a letter of its own, because a file that was loaded once is kept
it('draws the pins while the fonts do not load, and stores the tile once they do', async () => {
  showPlaces([marker('Bühne 日', CENTRE)]);
  const version = await currentVersion();
  const letters = jest.spyOn(globalThis, 'fetch');
  letters.mockRejectedValue(new TypeError('fetch failed'));
  const incomplete = await fetchTile(version, tileOf(CENTRE));
  expect(incomplete.status).toBe(200);
  expect(incomplete.headers.get('Cache-Control')).toBe('no-store');
  const { x, y } = toGridPixel(CENTRE, RESOLUTION);
  const pixelAt = await readPixels(incomplete);
  expect(pixelAt(Math.floor(x % TILE), Math.floor(y % TILE))[3]).toBe(255);

  letters.mockImplementation(() => Promise.resolve(new Response('')));
  now += 10_000;
  const complete = await fetchTile(version, tileOf(CENTRE));
  expect(complete.headers.get('Cache-Control')).toBe('public, max-age=86400');
});

it('gets over a stall of the font server, and asks it only once for a file', async () => {
  showPlaces([marker('Bühne Ω', CENTRE)]);
  const version = await currentVersion();
  const letters = jest.spyOn(globalThis, 'fetch');
  letters.mockClear();
  letters.mockRejectedValueOnce(new TypeError('fetch failed'));
  const first = await fetchTile(version, tileOf(CENTRE));
  expect(first.headers.get('Cache-Control')).toBe('public, max-age=86400');
  const requests = letters.mock.calls.length;

  // another resolution has the same letters
  const { x, y } = toGridPixel(CENTRE, 1);
  const tile = { column: Math.floor(x / TILE), row: Math.floor(y / TILE) };
  const second = await fetchTile(version, tile, '1');
  expect(second.status).toBe(200);
  expect(letters).toHaveBeenCalledTimes(requests);
});

it('does not ask again right away when the font server turns it down', async () => {
  showPlaces([marker('Bühne Ж', CENTRE)]);
  const version = await currentVersion();
  const letters = jest.spyOn(globalThis, 'fetch');
  letters.mockClear();
  letters.mockImplementation(() => Promise.resolve(new Response('', { status: 429 })));
  const response = await fetchTile(version, tileOf(CENTRE));
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  const urls = letters.mock.calls.map(([url]) => url as string);
  expect(urls).not.toHaveLength(0);
  expect(new Set(urls).size).toBe(urls.length);
});

it('draws a name with an emoji without the emoji', async () => {
  showPlaces([marker('Bühne 🎪', CENTRE)]);
  jest.spyOn(globalThis, 'fetch').mockImplementation((url) => {
    const isLatin = (url as string).endsWith('/0-255.pbf');
    return Promise.resolve(new Response('', { status: isLatin ? 200 : 404 }));
  });
  const response = await fetchTile(await currentVersion(), tileOf(CENTRE));
  expect(response.status).toBe(200);
});
