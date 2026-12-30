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

import { GET } from '@/app/api/map/wms/route';
import { toLv95 } from '@/features/map/picture/swiss-grid';
import sharp from 'sharp';

const CENTRE: [number, number] = [8.301_55, 46.501_69];
const LAYER = 'ch.conveniat27.lagerplatz';

const text = (value: string, fields?: object): object => {
  const words = { type: 'text', text: value, format: 0, version: 1 };
  const child = fields === undefined ? words : { type: 'link', fields, children: [words] };
  return { root: { type: 'root', children: [{ type: 'paragraph', children: [child] }] } };
};

const place = (id: string, more: object = {}): object => ({
  id,
  title: id,
  geometry: { coordinates: CENTRE },
  color: '#16a672',
  icon: 'Tent',
  importance: 'high',
  images: [],
  ...more,
});

const square = (reach: number): [number, number][] => [
  [CENTRE[0] - reach, CENTRE[1] - reach],
  [CENTRE[0] + reach, CENTRE[1] - reach],
  [CENTRE[0] + reach, CENTRE[1] + reach],
  [CENTRE[0] - reach, CENTRE[1] + reach],
];

const area = (id: string, reach: number, more: object = {}): object =>
  place(id, { geometry: { coordinates: square(reach) }, isInteractive: true, ...more });

const showPlaces = (points: object[], polygons: object[] = []): void => {
  loadMapAnnotations.mockResolvedValue({
    campMapAnnotationPoints: points,
    campMapAnnotationPolygons: polygons,
  });
};

const ask = (parameters: Record<string, string | number>): Promise<Response> => {
  const query = new URLSearchParams(
    Object.entries(parameters).map(([name, value]) => [name, String(value)]),
  );
  return GET(new Request(`https://camp.example/api/map/wms?${query.toString()}`));
};

/** A picture of 100 pixels to a side at a meter per pixel, with a position in its middle. */
const around = (position: [number, number]): Record<string, string | number> => {
  const [east, north] = toLv95(position);
  const bbox = [east - 50, north - 50, east + 50, north + 50].join(',');
  return {
    SERVICE: 'WMS',
    VERSION: '1.3.0',
    CRS: 'EPSG:2056',
    BBOX: bbox,
    WIDTH: 100,
    HEIGHT: 100,
  };
};

interface Found {
  id: string;
  geometry: { type: string };
  properties: { name: string; description: string };
}

const click = async (position: [number, number], more: object = {}): Promise<Found[]> => {
  const point = { QUERY_LAYERS: LAYER, LAYERS: LAYER, I: 50, J: 50, FEATURE_COUNT: 10, ...more };
  const response = await ask({ ...around(position), REQUEST: 'GetFeatureInfo', ...point });
  expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
  const { features } = (await response.json()) as { features: Found[] };
  return features;
};

/** The box of map.geo.admin.ch at a meter per pixel: 100 pixels to each side, not quite a square. */
const clickEastOfCentre = (meters: number): Promise<Found[]> => {
  const [east, north] = toLv95(CENTRE);
  const x = east + meters;
  return click(CENTRE, { BBOX: [x - 99.2, north - 101.07, x + 99.2, north + 101.07].join(',') });
};

let now = Date.now();

beforeEach(() => {
  // every test reads the places anew
  now += 60_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  // the files of the fonts are there and hold no letters, so there are only shapes
  jest.spyOn(globalThis, 'fetch').mockImplementation(() => Promise.resolve(new Response('')));
  mockEnvironment.FEATURE_ENABLE_CAMP_MAP_WMTS = true;
  showPlaces([place('stage')]);
});

afterEach(() => jest.restoreAllMocks());

it('does not exist where it is switched off', async () => {
  mockEnvironment.FEATURE_ENABLE_CAMP_MAP_WMTS = false;
  const response = await ask({ REQUEST: 'GetCapabilities' });
  expect(response.status).toBe(404);
});

it('says that its layer can be clicked, in the language it is asked for', async () => {
  const response = await ask({ service: 'WMS', request: 'GetCapabilities', lang: 'fr' });
  const description = await response.text();
  expect(description).toContain('<Layer queryable="1">');
  expect(description).toContain('Terrain de camp');
});

it('draws a pin where it is, on nothing', async () => {
  const response = await ask({ ...around(CENTRE), REQUEST: 'GetMap', LAYERS: LAYER });
  expect(response.headers.get('Content-Type')).toBe('image/png');
  const png = Buffer.from(await response.arrayBuffer());
  // eslint-disable-next-line @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access -- ESLint cannot resolve sharp's types
  const pixels = (await sharp(png).ensureAlpha().raw().toBuffer()) as Buffer;
  expect(pixels).toHaveLength(100 * 100 * 4);
  expect(pixels[(50 * 100 + 50) * 4 + 3]).toBe(255);
  expect(pixels[3]).toBe(0);
});

it('refuses what it cannot draw', async () => {
  const request = { ...around(CENTRE), REQUEST: 'GetMap', LAYERS: LAYER };
  const refused = await Promise.all([
    ask({ ...request, LAYERS: 'other' }),
    ask({ ...request, CRS: 'EPSG:3857' }),
    ask({ ...request, WIDTH: 5000 }),
    ask({ ...request, HEIGHT: 50 }),
    ask({ ...request, BBOX: '1,2,3' }),
    ask({ ...request, BBOX: 'a,b,c,d' }),
  ]);
  expect(refused.map(({ status }) => status)).toStrictEqual([400, 400, 400, 400, 400, 400]);
  const [first] = await Promise.all(refused.map((response) => response.text()));
  expect(first).toContain('code="LayerNotDefined"');
});

it('finds the pin that is clicked, and not the area under it', async () => {
  showPlaces([place('stage')], [area('meadow', 0.002)]);
  const found = await click(CENTRE);
  expect(found.map(({ id }) => id)).toStrictEqual(['stage']);
  expect(found[0]?.geometry.type).toBe('Point');
});

it('reads a click of map.geo.admin.ch at the scale of its map, not of the box it sends', async () => {
  showPlaces([place('stage')], [area('field', 0.01)]);
  const [onPin, nextToPin] = [await clickEastOfCentre(8), await clickEastOfCentre(25)];
  expect(onPin.map(({ id }) => id)).toEqual(['stage']);
  expect(nextToPin.map(({ id }) => id)).toEqual(['field']);
});

it('finds the areas around a click, the smallest first', async () => {
  showPlaces([], [area('camp', 0.004), area('church', 0.002)]);
  const found = await click(CENTRE);
  expect(found.map(({ id }) => id)).toStrictEqual(['church', 'camp']);
  expect(await click(CENTRE, { FEATURE_COUNT: 1 })).toHaveLength(1);
});

it('finds nothing next to the places, at a hidden one, and in an area that does not open', async () => {
  expect(await click([8.31, 46.505])).toStrictEqual([]);
  showPlaces(
    [place('secret', { hiddenOnDefaultMap: true })],
    [area('forest', 0.002, { isInteractive: false })],
  );
  now += 60_000;
  expect(await click(CENTRE)).toStrictEqual([]);
});

it('tells what the app says about a place', async () => {
  showPlaces([
    place('stage', {
      title: 'Bühne <1>',
      description: text('Programm', { linkType: 'custom', url: '/programm' }),
      openingHours: [{ day: 'monday', time: '08:00 - 18:00' }, { time: '20:00' }],
      images: [{ id: 'i', url: '/media/stage.webp', alt_de: 'Die "Bühne"' }],
    }),
  ]);
  const [found] = await click(CENTRE);
  expect(found?.properties.name).toBe('Bühne &lt;1&gt;');
  const description = found?.properties.description ?? '';
  // full addresses, as they are shown on another website
  expect(description).toContain('<a href="https://camp.example/programm">Programm</a>');
  expect(description).toContain('Montag: 08:00 - 18:00');
  expect(description).toContain('Täglich: 20:00');
  expect(description).toContain('src="https://camp.example/media/stage.webp"');
  expect(description).toContain('alt="Die &quot;Bühne&quot;"');
  expect(description).toContain('https://camp.example/app/map?locationId=stage');
});

it('writes a link that would run something as its words', async () => {
  const fields = { linkType: 'custom', url: 'javascript:alert(1)' };
  showPlaces([place('stage', { description: text('Hier', fields) })]);
  const [found] = await click(CENTRE);
  expect(found?.properties.description).toContain('Hier');
  expect(found?.properties.description).not.toContain('javascript');
});

it('tells a new description although the picture stays the same', async () => {
  showPlaces([place('stage', { description: text('Alt') })]);
  await click(CENTRE);
  showPlaces([place('stage', { description: text('Neu') })]);
  now += 60_000;
  const [found] = await click(CENTRE);
  expect(found?.properties.description).toContain('Neu');
});
