import { environmentVariables } from '@/config/environment-variables';
import { getCampMapTiles, MissingFontsError, tileRange } from '@/features/map/api/camp-map-tiles';
import { resolutionOf, tilePath } from '@/features/map/api/wmts-capabilities';
import { enabledLocales } from '@/features/payload-cms/payload-cms/locales';
import { createLogger } from '@/utils/server-logger';

const logger = createLogger('api:camp-map-wmts');

/** A map on another site may read the answer, whatever it is. */
const answer = (status: number, headers: Record<string, string> = {}): Response =>
  new Response(undefined, {
    status,
    headers: { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store', ...headers },
  });

/** Takes a number in one spelling only: nginx would store the tile of `007` next to that of `7`. */
const toIndex = (value: string): number =>
  /^(?:0|[1-9]\d{0,6})$/.test(value) ? Number(value) : -1;

interface TileParameters {
  locale: string;
  version: string;
  matrix: string;
  column: string;
  /** with the ending of the file, like `778.png` */
  row: string;
}

/**
 * A tile of the camp map, see-through where the map has no place.
 *
 * An address with another version leads to the tile as it is now: it comes from a map that was
 * opened before a change, or during a release from the other build. It draws nothing by itself, so
 * made-up versions cost no work.
 */
export const GET = async (
  _request: Request,
  { params }: { params: Promise<TileParameters> },
): Promise<Response> => {
  const { locale: requested, version, matrix, column, row: file } = await params;
  if (!environmentVariables.FEATURE_ENABLE_CAMP_MAP_WMTS) return answer(404);

  const locale = enabledLocales.find((enabled) => enabled === requested);
  const resolution = resolutionOf(matrix);
  const row = file.endsWith('.png') ? file.slice(0, -'.png'.length) : '';
  if (locale === undefined || resolution === undefined) return answer(404);

  const tile = { resolution, column: toIndex(column), row: toIndex(row) };
  const range = tileRange(resolution);
  const exists =
    tile.column >= range.firstColumn &&
    tile.column <= range.lastColumn &&
    tile.row >= range.firstRow &&
    tile.row <= range.lastRow;
  if (!exists) return answer(404);

  const tiles = await getCampMapTiles(locale);
  if (tiles.version !== version) {
    const current = { matrix, column: String(tile.column), row: String(tile.row) };
    return answer(307, { Location: tilePath(locale, tiles.version, current) });
  }

  try {
    const png = await tiles.drawTile(tile);
    return new Response(new Uint8Array(png), {
      headers: {
        'Content-Type': 'image/png',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch (error) {
    if (!(error instanceof MissingFontsError)) throw error;
    logger.warn('Drew no tile of the camp map, its fonts did not load', { error });
    return answer(503, { 'Retry-After': '10' });
  }
};
