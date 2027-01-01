import { CACHE_NAMES } from '@/features/service-worker/constants';
import { staleBuildPagePlugin } from '@/features/service-worker/offline-support/build-skew-reporting';
import { failedRenderPlugin } from '@/features/service-worker/offline-support/failed-render';
import { offlineRegistry } from '@/features/service-worker/offline-support/offline-registry';
import { mayReplaceSavedPage } from '@/features/service-worker/offline-support/prefetch';
import { defaultCache } from '@serwist/next/worker';
import type { PrecacheEntry, RuntimeCaching, SerwistGlobalConfig, SerwistPlugin } from 'serwist';
import {
  CacheableResponsePlugin,
  CacheFirst,
  ExpirationPlugin,
  NetworkFirst,
  NetworkOnly,
  Serwist,
  StaleWhileRevalidate,
} from 'serwist';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const isDevelopment = process.env.NODE_ENV === 'development';

// A 200 HTML page under an asset URL is a soft 404 or a captive portal (camp wifi), never the asset.
const htmlErrorPreventionPlugin: SerwistPlugin = {
  // Prevent caching HTML error responses as assets
  cacheWillUpdate: ({ response }) => {
    if (response.headers.get('content-type')?.includes('text/html') === true) {
      return;
    }
    return response;
  },
  // Validate cached responses before serving - reject HTML error pages
  cachedResponseWillBeUsed: ({ cachedResponse }) => {
    if (cachedResponse?.headers.get('content-type')?.includes('text/html') === true) {
      return;
    }
    return cachedResponse;
  },
};

const cssCaching: RuntimeCaching = {
  matcher: /\/_next\/static\/.*\.css$/,
  handler: isDevelopment
    ? new NetworkOnly()
    : new StaleWhileRevalidate({
        cacheName: CACHE_NAMES.CSS,
        plugins: [
          new CacheableResponsePlugin({
            statuses: [200],
          }) as SerwistPlugin,
          htmlErrorPreventionPlugin,
        ],
      }),
};

const jsCaching: RuntimeCaching = {
  matcher: /\/_next\/static\/.*\.js$/,
  handler: isDevelopment
    ? new NetworkOnly()
    : new StaleWhileRevalidate({
        cacheName: CACHE_NAMES.JS,
        plugins: [
          new CacheableResponsePlugin({
            statuses: [200],
          }) as SerwistPlugin,
          htmlErrorPreventionPlugin,
        ],
      }),
};

const immutableStaticAssetsCaching: RuntimeCaching = {
  matcher: /\/_next\/static\/(?:immutable|chunks)\/.*$/,
  handler: new CacheFirst({
    cacheName: CACHE_NAMES.JS,
    plugins: [
      new CacheableResponsePlugin({
        statuses: [200],
      }) as SerwistPlugin,
      htmlErrorPreventionPlugin,
    ],
  }),
};

const rscCaching: RuntimeCaching = {
  matcher: ({ request, url }) =>
    request.headers.get('RSC') === '1' ||
    request.headers.get('Next-Router-Prefetch') === '1' ||
    url.searchParams.has('_rsc'),
  handler: new NetworkOnly(),
};

const fontCaching: RuntimeCaching = {
  matcher: /\/_next\/static\/media\/.*\.(woff2?|ttf|otf|eot)($|\?)/,
  handler: new CacheFirst({
    cacheName: CACHE_NAMES.FONTS,
    plugins: [
      new CacheableResponsePlugin({ statuses: [200] }) as SerwistPlugin,
      new ExpirationPlugin({ maxEntries: 50 }),
    ],
  }),
};

const nextFontCaching: RuntimeCaching = {
  matcher: /\/__nextjs_font\/.*/,
  handler: new CacheFirst({
    cacheName: CACHE_NAMES.NEXTJS_FONTS,
    plugins: [new CacheableResponsePlugin({ statuses: [200] }) as SerwistPlugin],
  }),
};

const imageCaching: RuntimeCaching = {
  matcher: /\.(png|jpg|jpeg|svg|gif|webp|ico)($|\?)/,
  handler: isDevelopment
    ? new NetworkOnly()
    : new StaleWhileRevalidate({
        cacheName: CACHE_NAMES.IMAGES,
        plugins: [
          new CacheableResponsePlugin({ statuses: [200] }) as SerwistPlugin,
          htmlErrorPreventionPlugin,
        ],
      }),
};

const nextImageCaching: RuntimeCaching = {
  matcher: ({ url }) => url.pathname.startsWith('/_next/image'),
  handler: isDevelopment
    ? new NetworkOnly()
    : new StaleWhileRevalidate({
        cacheName: CACHE_NAMES.IMAGES,
        plugins: [
          new CacheableResponsePlugin({ statuses: [200] }) as SerwistPlugin,
          htmlErrorPreventionPlugin,
        ],
      }),
};

/** Keeps a page of a new release from replacing the saved copy before its files are there. */
const completePagePlugin: SerwistPlugin = {
  cacheWillUpdate: async ({ request, response }) =>
    (await mayReplaceSavedPage(request.url, await response.clone().text())) ? response : undefined,
};

const pageCaching: RuntimeCaching = {
  matcher: ({ request }: { request: Request }): boolean =>
    request.method === 'GET' && request.destination === 'document',
  handler: new NetworkFirst({
    cacheName: CACHE_NAMES.PAGES,
    networkTimeoutSeconds: 2,
    plugins: [
      new CacheableResponsePlugin({
        statuses: [200],
      }) as SerwistPlugin,
      failedRenderPlugin,
      completePagePlugin,
      new ExpirationPlugin({
        maxEntries: 50,
        maxAgeSeconds: 14 * 24 * 60 * 60,
      }),
      // last, so it sees the cached copy the other plugins let through
      staleBuildPagePlugin,
    ],
  }),
};

/**
 * Builds the Serwist instance of the worker. It takes over the caching rules of the features as they
 * are at this moment, so call it after every feature registered with the `offlineRegistry`.
 */
export const createSerwist = (): Serwist =>
  new Serwist({
    precacheEntries: self.__SW_MANIFEST ?? [],
    skipWaiting: true,
    clientsClaim: true,
    navigationPreload: false,
    runtimeCaching: [
      immutableStaticAssetsCaching,
      cssCaching,
      jsCaching,
      rscCaching,
      fontCaching,
      nextFontCaching,
      imageCaching,
      nextImageCaching,
      pageCaching,
      ...offlineRegistry.getRuntimeCaching(),
      ...defaultCache,
    ],
    fallbacks: {
      entries: [
        {
          url: '/~offline',
          matcher({ request }): boolean {
            return request.destination === 'document';
          },
        },
      ],
    },
  });
