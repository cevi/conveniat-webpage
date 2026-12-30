import { environmentVariables } from '@/config/environment-variables';
import { getCampMapTiles } from '@/features/map/api/camp-map-tiles';
import { wmtsCapabilities } from '@/features/map/api/wmts-capabilities';
import { enabledLocales } from '@/features/payload-cms/payload-cms/locales';

/**
 * Describes the camp map as a WMTS, for a map like map.geo.admin.ch to lay over its own. Public
 * like the camp map in the app. It answers every request with the description, which names the
 * address of the tiles.
 *
 * The language is `?lang=`, which map.geo.admin.ch adds by itself.
 */
export const GET = async (request: Request): Promise<Response> => {
  // read before the flag, or `next build` would store the answer it gives without one
  const requested = new URL(request.url).searchParams.get('lang');
  if (!environmentVariables.FEATURE_ENABLE_CAMP_MAP_WMTS) {
    return new Response(undefined, { status: 404 });
  }
  const locale = enabledLocales.find((enabled) => enabled === requested) ?? 'de';
  const { version } = await getCampMapTiles(locale);
  const host = environmentVariables.APP_HOST_URL;
  return new Response(wmtsCapabilities({ host, locale, version }), {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      // it names the version of the tiles, so this is how long a change of the map takes
      'Cache-Control': 'public, max-age=60',
    },
  });
};
