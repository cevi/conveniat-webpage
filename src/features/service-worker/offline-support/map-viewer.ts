import { CACHE_NAMES } from '@/features/service-worker/constants';
import { offlineRegistry } from '@/features/service-worker/offline-support/offline-registry';
import { CacheFirst, ExpirationPlugin, type RouteHandler, type SerwistPlugin } from 'serwist';

declare const self: ServiceWorkerGlobalScope;

const tilesBaseUrl = 'https://vectortiles0.geo.admin.ch/tiles/';
const tilesStyleBaseUrl = 'https://vectortiles.geo.admin.ch/tiles/';
const stylesBaseUrl = 'https://vectortiles.geo.admin.ch/styles/';
const fontBaseUrl = 'https://vectortiles.geo.admin.ch/fonts/';
// Detect the deployment from the worker's own origin instead of importing
// environment-variables: that module reads `process.env`, which does not exist
// inside a service worker (#1492).
const isKonektaDeployment = self.location.origin === 'https://konekta.ch';

/**
 * Every font the map styles in `public/vector-map/` label with. MapLibre asks for one file per
 * font stack; a stack missing here has no labels offline, only MapLibre's local fallback font.
 */
const mapFonts = [
  'Frutiger Neue Regular',
  'Frutiger Neue Medium',
  'Frutiger Neue Italic',
  'Frutiger Neue Condensed Regular',
  'Frutiger Neue Condensed Medium',
] as const;

/** The Latin-1 glyphs of every map font, which covers German, French and English labels. */
export const glyphUrlsToPrecache: string[] = mapFonts.map(
  (font) => `${fontBaseUrl}${encodeURIComponent(font)}/0-255.pbf`,
);

const sharedUrlsToPrecache: string[] = [
  ...glyphUrlsToPrecache,

  // configs for map viewer
  `${tilesStyleBaseUrl}ch.swisstopo.base.vt/v1.0.0/tiles.json`,
  `${tilesStyleBaseUrl}ch.swisstopo.relief.vt/v1.0.0/tiles.json`,

  // standard resolution sprites
  `${stylesBaseUrl}ch.swisstopo.basemap_world.vt/sprite/sprite.json`,
  `${stylesBaseUrl}ch.swisstopo.basemap_world.vt/sprite/sprite.png`,

  // high-dpi (retina) sprites
  `${stylesBaseUrl}ch.swisstopo.basemap_world.vt/sprite/sprite@2x.json`,
  `${stylesBaseUrl}ch.swisstopo.basemap_world.vt/sprite/sprite@2x.png`,

  // --- MAP TILES ---
  // Zoom Levels 3-6 (Base), where both campsites share a tile
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/3/4/2.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/4/8/5.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/5/16/11.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/6/33/22.pbf`,
];

const conveniatMapTilesToPrecache: string[] = [
  // Zoom Levels 7-14 (Base) and 12-14 (Relief) - Conveniat campsite at 8.301211/46.502822
  // Base
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/7/66/45.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/8/133/90.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/9/267/181.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/10/535/362.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/11/1071/724.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/12/2141/1448.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/12/2141/1449.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/12/2142/1448.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/12/2142/1449.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/13/4283/2896.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/13/4283/2897.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/13/4283/2898.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/13/4283/2899.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/13/4284/2896.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/13/4284/2897.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/13/4284/2898.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/13/4284/2899.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/13/4285/2896.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/13/4285/2897.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/13/4285/2898.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/13/4285/2899.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/14/8568/5794.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/14/8568/5795.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/14/8568/5796.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/14/8568/5797.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/14/8569/5794.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/14/8569/5795.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/14/8569/5796.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/14/8569/5797.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/14/8570/5794.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/14/8570/5795.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/14/8570/5796.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/14/8570/5797.pbf`,

  // Relief
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/12/2141/1448.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/12/2141/1449.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/12/2142/1448.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/12/2142/1449.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/13/4283/2896.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/13/4283/2897.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/13/4283/2898.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/13/4283/2899.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/13/4284/2896.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/13/4284/2897.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/13/4284/2898.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/13/4284/2899.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/13/4285/2896.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/13/4285/2897.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/13/4285/2898.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/13/4285/2899.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/14/8568/5794.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/14/8568/5795.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/14/8568/5796.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/14/8568/5797.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/14/8569/5794.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/14/8569/5795.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/14/8569/5796.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/14/8569/5797.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/14/8570/5794.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/14/8570/5795.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/14/8570/5796.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/14/8570/5797.pbf`,
];

const konektaMapTilesToPrecache: string[] = [
  // Zoom Levels 7-14 (Base) and 12-14 (Relief) - Konekta campsite at 8.671077/47.597116
  // Base
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/7/67/44.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/8/134/89.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/9/268/178.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/10/536/357.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/11/1073/715.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/12/2146/1430.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/12/2146/1431.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/12/2147/1430.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/12/2147/1431.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/13/4292/2860.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/13/4292/2861.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/13/4292/2862.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/13/4292/2863.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/13/4293/2860.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/13/4293/2861.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/13/4293/2862.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/13/4293/2863.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/13/4294/2860.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/13/4294/2861.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/13/4294/2862.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/13/4294/2863.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/14/8585/5721.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/14/8585/5722.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/14/8585/5723.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/14/8585/5724.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/14/8586/5721.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/14/8586/5722.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/14/8586/5723.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/14/8586/5724.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/14/8587/5721.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/14/8587/5722.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/14/8587/5723.pbf`,
  `${tilesBaseUrl}ch.swisstopo.base.vt/v1.0.0/14/8587/5724.pbf`,

  // Relief
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/12/2146/1430.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/12/2146/1431.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/12/2147/1430.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/12/2147/1431.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/13/4292/2860.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/13/4292/2861.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/13/4292/2862.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/13/4292/2863.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/13/4293/2860.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/13/4293/2861.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/13/4293/2862.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/13/4293/2863.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/13/4294/2860.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/13/4294/2861.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/13/4294/2862.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/13/4294/2863.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/14/8585/5721.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/14/8585/5722.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/14/8585/5723.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/14/8585/5724.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/14/8586/5721.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/14/8586/5722.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/14/8586/5723.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/14/8586/5724.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/14/8587/5721.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/14/8587/5722.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/14/8587/5723.pbf`,
  `${tilesBaseUrl}ch.swisstopo.relief.vt/v1.0.0/14/8587/5724.pbf`,
];

const mapTilesToPrecache = isKonektaDeployment
  ? konektaMapTilesToPrecache
  : conveniatMapTilesToPrecache;

const urlsToPrecache: string[] = [...sharedUrlsToPrecache, ...mapTilesToPrecache];

/**
 * Normalizes a tile URL from any load-balanced server (vectortiles0-4)
 * to the canonical vectortiles0 used for precaching.
 */
export function normalizeTileUrl(url: string): string {
  return url.replace(/vectortiles[0-9]/, 'vectortiles0');
}

export const tileURLRewriter = (): RouteHandler => {
  return async ({ request }: { request: Request }) => {
    const url = new URL(request.url);

    if (
      url.pathname.startsWith('/en/app/map') ||
      url.pathname.startsWith('/fr/app/map') ||
      url.pathname.startsWith('/de/app/map')
    ) {
      return Response.redirect('/app/map', 301);
    }

    const tileRegex =
      /https:\/\/vectortiles[0-9]?\.geo\.admin\.ch\/tiles\/(ch\.swisstopo\..*\.vt\/v[0-9]\.[0-9]\.[0-9])\/([0-9]+\/[0-9]+\/[0-9]+\.pbf)/;
    const match = request.url.match(tileRegex);

    if (match !== null) {
      const newTileUrl = normalizeTileUrl(request.url);

      try {
        const cachedResponse = await caches.match(newTileUrl);
        if (cachedResponse) return cachedResponse;
      } catch (error) {
        console.error(`Error trying to fetch rewritten tile URL: ${newTileUrl}`, error);
      }
    }

    const pagesCache = await caches.open(CACHE_NAMES.PAGES);

    // Map Page Fallback
    if (url.pathname.startsWith('/app/map') && request.destination === 'document') {
      const cachedMapPage = await pagesCache.match('/app/map', { ignoreVary: true });
      if (cachedMapPage) return cachedMapPage;
    }

    return Response.error();
  };
};

export const registerMapOfflineSupport: () => void = (): void => {
  /**
   * Plugin to normalize tile URLs before cache lookup.
   * This ensures vectortiles0-4 all resolve to the same cache key (vectortiles0).
   */
  const tileNormalizationPlugin: SerwistPlugin = {
    cacheKeyWillBeUsed: ({ request }) => {
      const normalizedUrl = normalizeTileUrl(request.url);
      // Return a new Request with the normalized URL if it changed
      if (normalizedUrl !== request.url) {
        return new Request(normalizedUrl, { mode: request.mode });
      }
      return request;
    },
  };

  const downloadedUrls = new Set(urlsToPrecache);

  offlineRegistry.register('map-viewer', {
    precacheAssets: urlsToPrecache,
    prefetchUrls: ['/app/map'],
    runtimeCaching: [
      {
        // The camp map has a cache of its own, without an expiration: a phone has to keep it for
        // the whole camp, however far someone panned and however long ago it was downloaded.
        matcher: ({ url }): boolean => downloadedUrls.has(normalizeTileUrl(url.href)),
        handler: new CacheFirst({
          cacheName: CACHE_NAMES.MAP_TILES,
          plugins: [tileNormalizationPlugin],
        }),
      },
      {
        // Fonts too: otherwise they fall to the generic cross-origin rule, which waits for the
        // network first, and wifi without an uplink leaves the map unlabelled until it times out.
        matcher: /https:\/\/vectortiles[0-9]?\.geo\.admin\.ch\/(tiles|styles|fonts)\/.*/,
        handler: new CacheFirst({
          cacheName: CACHE_NAMES.MAP_TILES_BROWSED,
          plugins: [
            tileNormalizationPlugin,
            new ExpirationPlugin({
              maxEntries: 1000,
              maxAgeSeconds: 30 * 24 * 60 * 60,
            }),
          ],
        }),
      },
    ],
  });
};
