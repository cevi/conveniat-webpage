import { environmentVariables } from '@/config/environment-variables';
import { getCampMapTiles } from '@/features/map/api/camp-map-tiles';
import { describePlace } from '@/features/map/api/describe-place';
import { MAX_PICTURE_SIDE, WMS_LAYER, wmsCapabilities } from '@/features/map/api/wms-capabilities';
import type { Size } from '@/features/map/picture/projection';
import { lv95ToGridPixel, toLv95 } from '@/features/map/picture/swiss-grid';
import { enabledLocales } from '@/features/payload-cms/payload-cms/locales';
import { escapeHTML } from '@/features/payload-cms/payload-cms/utils/html-utils';
import type { Locale } from '@/types/types';
import config from '@payload-config';
import { getPayload } from 'payload';

/** Meters per pixel between which the map is drawn, far beyond what shows a camp. */
const RESOLUTION_LIMITS = { min: 0.05, max: 200 } as const;

/** How many pictures may wait for their turn. They are drawn one after the other. */
const MAX_WAITING = 20;

/** A map on another site may read the answer, whatever it is. */
const answer = (
  body: BodyInit | undefined,
  contentType: string,
  { status = 200, cacheControl = 'no-store' }: { status?: number; cacheControl?: string } = {},
): Response =>
  new Response(body, {
    status,
    headers: {
      'Content-Type': contentType,
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': cacheControl,
    },
  });

/** The request asks for something the WMS does not have. */
class WmsRequestError extends Error {
  override name = 'WmsRequestError';

  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** @param message a fixed text, never a value of the request */
const exceptionReport = (code: string, message: string): string =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<ServiceExceptionReport version="1.3.0" ` +
  `xmlns="http://www.opengis.net/ogc"><ServiceException code="${code}">${message}` +
  `</ServiceException></ServiceExceptionReport>\n`;

type WmsParameters = ReadonlyMap<string, string>;

interface RequestedBox extends Size {
  west: number;
  north: number;
  /** Meters per pixel from west to east and from north to south. */
  metersPerPixel: [horizontal: number, vertical: number];
}

const readBox = (parameters: WmsParameters): RequestedBox => {
  const system = parameters.get('crs') ?? parameters.get('srs');
  if (system !== 'EPSG:2056') throw new WmsRequestError('InvalidCRS', 'Only EPSG:2056 exists');

  const [width, height] = ['width', 'height'].map((name) => Number(parameters.get(name)));
  const isSide = (side: number | undefined): side is number =>
    Number.isInteger(side) && Number(side) >= 1 && Number(side) <= MAX_PICTURE_SIDE;
  if (!isSide(width) || !isSide(height)) {
    throw new WmsRequestError(
      'InvalidParameterValue',
      `WIDTH and HEIGHT go from 1 to ${MAX_PICTURE_SIDE}`,
    );
  }

  const corners = (parameters.get('bbox') ?? '').split(',').map(Number);
  const [west = Number.NaN, south = Number.NaN, east = Number.NaN, north = Number.NaN] = corners;
  // rounded, so the same resolution has the same value wherever the map is
  const horizontal = Number(((east - west) / width).toPrecision(9));
  const vertical = (north - south) / height;
  const isInRange = horizontal >= RESOLUTION_LIMITS.min && horizontal <= RESOLUTION_LIMITS.max;
  // `vertical` is not a number either when a corner is missing
  if (corners.length !== 4 || !isInRange || !(vertical > 0)) throw unfitBox();
  return { west, north, width, height, metersPerPixel: [horizontal, vertical] };
};

const unfitBox = (): WmsRequestError =>
  new WmsRequestError('InvalidParameterValue', 'BBOX does not fit WIDTH and HEIGHT');

/** A picture may be a pixel off, not stretched. */
const isEven = ({ height, metersPerPixel: [horizontal, vertical] }: RequestedBox): boolean =>
  Math.abs((vertical / horizontal) * height - height) <= 1;

/**
 * Meters per pixel of the map somebody clicked on.
 *
 * map.geo.admin.ch does not send the box of its map. It makes one of 100 by 100 pixels around the
 * click, but takes the 100 pixels as the radius, so the box covers twice the ground. It also makes
 * it in degrees, so it is a few percent off a square, which no other map does.
 */
const clickedResolution = (box: RequestedBox): number => {
  const [horizontal, vertical] = box.metersPerPixel;
  if (isEven(box)) return horizontal;
  const isAroundClick = box.width === 100 && box.height === 100;
  if (!isAroundClick || Math.abs(vertical / horizontal - 1) > 0.1) throw unfitBox();
  // the mean is what it started from, and two digits are enough for each of its zoom levels
  return Number(((horizontal + vertical) / 2 / 2).toPrecision(2));
};

let lastPicture: Promise<unknown> = Promise.resolve();
let waiting = 0;

/** Draws one picture at a time, so a map that asks for many does not take the memory of the app. */
const inTurn = async <T>(draw: () => Promise<T>): Promise<T> => {
  waiting++;
  const picture = lastPicture.then(draw);
  lastPicture = picture.catch(() => {});
  try {
    return await picture;
  } finally {
    waiting--;
  }
};

const getMap = async (parameters: WmsParameters, locale: Locale): Promise<Response> => {
  if (parameters.get('layers') !== WMS_LAYER) {
    throw new WmsRequestError('LayerNotDefined', `The layer is ${WMS_LAYER}`);
  }
  if ((parameters.get('format') ?? 'image/png') !== 'image/png') {
    throw new WmsRequestError('InvalidFormat', 'The format is image/png');
  }
  const box = readBox(parameters);
  if (!isEven(box)) throw unfitBox();
  const { west, north, width, height } = box;
  const [resolution] = box.metersPerPixel;
  const part = { ...lv95ToGridPixel([west, north], resolution), width, height };
  if (waiting >= MAX_WAITING) return answer(undefined, 'text/plain', { status: 503 });
  const { drawPicture } = await getCampMapTiles(locale);
  const { png, isComplete } = await inTurn(() => drawPicture(part, resolution));
  return answer(new Uint8Array(png), 'image/png', {
    // it has no version in its address, so this is how long a change of the map takes
    cacheControl: isComplete ? 'public, max-age=60' : 'no-store',
  });
};

/** What is at a point of the map, as GeoJSON. A map shows the `name` and the `description`. */
const getFeatureInfo = async (parameters: WmsParameters, locale: Locale): Promise<Response> => {
  if (parameters.get('query_layers') !== WMS_LAYER) {
    throw new WmsRequestError('LayerNotDefined', `The layer is ${WMS_LAYER}`);
  }
  const box = readBox(parameters);
  // version 1.1.1 calls them X and Y
  const [column, row] = [
    parameters.get('i') ?? parameters.get('x'),
    parameters.get('j') ?? parameters.get('y'),
  ].map((value) => Number.parseInt(value ?? '', 10));
  const isInside = Number(column) >= 0 && Number(row) >= 0;
  if (column === undefined || row === undefined || !isInside) {
    throw new WmsRequestError('InvalidPoint', 'I and J are a pixel of the picture');
  }
  const requestedCount = Number.parseInt(parameters.get('feature_count') ?? '1', 10);
  const count = Math.max(requestedCount, 1);

  const { findPlaces, annotations } = await getCampMapTiles(locale);
  const [horizontal, vertical] = box.metersPerPixel;
  const clicked: [number, number] = [box.west + column * horizontal, box.north - row * vertical];
  const resolution = clickedResolution(box);
  const found = await findPlaces(lv95ToGridPixel(clicked, resolution), resolution);
  const { campMapAnnotationPoints: pins, campMapAnnotationPolygons: areas } = annotations;
  const payload = await getPayload({ config });
  const features = found.flatMap((id) => {
    const pin = pins.find((place) => place.id === id);
    if (pin !== undefined) {
      const coordinates = toLv95(pin.geometry.coordinates);
      return { place: pin, geometry: { type: 'Point', coordinates } };
    }
    // an area without information does not open in the app either
    const area = areas.find((place) => place.id === id && place.isInteractive);
    if (area === undefined) return [];
    const ring = area.geometry.coordinates.map((position) => toLv95(position));
    const coordinates = [[...ring, ...ring.slice(0, 1)]];
    return { place: area, geometry: { type: 'Polygon', coordinates } };
  });
  const collection = {
    type: 'FeatureCollection',
    features: await Promise.all(
      features.slice(0, count).map(async ({ place, geometry }) => ({
        type: 'Feature',
        id: place.id,
        geometry,
        properties: {
          name: escapeHTML(place.title),
          description: await describePlace(payload, place, locale),
        },
      })),
    ),
  };
  return answer(JSON.stringify(collection), 'application/json');
};

/**
 * The camp map as a WMS, for a map like map.geo.admin.ch to lay over its own. It looks like the
 * WMTS next to it, and a click on a place tells what the app says about it to everybody. Public like
 * the camp map in the app.
 *
 * The language is `LANG`, which map.geo.admin.ch adds by itself. Every picture is drawn for its
 * request, so the WMTS is the better one for a map without clicks.
 */
export const GET = async (request: Request): Promise<Response> => {
  // read before the flag, or `next build` would store the answer it gives without one
  const { searchParams } = new URL(request.url);
  if (!environmentVariables.FEATURE_ENABLE_CAMP_MAP_WMTS) {
    return new Response(undefined, { status: 404 });
  }
  // the names of the parameters may be written in any case
  const parameters = new Map(
    Array.from(searchParams, ([name, value]) => [name.toLowerCase(), value] as const),
  );
  const locale = enabledLocales.find((enabled) => enabled === parameters.get('lang')) ?? 'de';

  try {
    switch (parameters.get('request')?.toLowerCase()) {
      case 'getmap': {
        return await getMap(parameters, locale);
      }
      case 'getfeatureinfo': {
        return await getFeatureInfo(parameters, locale);
      }
      default: {
        const host = environmentVariables.APP_HOST_URL;
        return answer(wmsCapabilities({ host, locale }), 'text/xml; charset=utf-8', {
          cacheControl: 'public, max-age=60',
        });
      }
    }
  } catch (error) {
    if (!(error instanceof WmsRequestError)) throw error;
    const report = exceptionReport(error.code, error.message);
    return answer(report, 'text/xml; charset=utf-8', { status: 400 });
  }
};
