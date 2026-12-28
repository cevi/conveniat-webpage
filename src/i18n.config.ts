/**
 * Paths that should be excluded from next-i18n-router.
 */
export const i18nExcludedRoutes: string[] = [
  // Static Assets and Images
  'imgs',
  'favicon-96x96.png',
  'favicon.ico',
  'apple-touch-icon.png',
  'web-app-manifest-192x192.png',
  'web-app-manifest-512x512.png',
  'favicon.svg',
  'notification-icon.png',
  'screenshots',

  // system endpoints
  'status',

  // app landing page (is localized manually)
  'entrypoint',
  'login',

  // concept pages, in German with an interface in the language of the cookie
  'konzepte',

  // Internal Paths (API, Admin Panel of Payload CMS)
  '_next',
  'api',
  'admin',
  'admin-block-images',
  '.well-known',

  // posthog analytics
  'ingest',

  // map styles
  'vector-map',

  // Static Files (Service Workers, Manifests, SEO)
  'serwist',
  'sw.js',
  'sw.js.map',
  'manifest.webmanifest',
  'manifest.json',
  'sitemap.xml',
  'robots.txt',
  'apple-app-site-association',
] as const;
