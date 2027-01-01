import { cachingHeaders, optimizedImageMinimumCacheTTL } from '@/cache-control';
import { limitClientHintsToAdminPanel } from '@/client-hint-headers';
import { deploymentId } from '@/config/deployment-id';
import { securityHeaders } from '@/security-headers';
import { logStartupBanner } from '@/utils/startup-banner';
import { withPayload } from '@payloadcms/next/withPayload';
import { withPostHogConfig } from '@posthog/nextjs-config';
import type { NextConfig } from 'next';
import type { Rewrite } from 'next/dist/lib/load-custom-routes';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

// Prevent duplicate logs when webpack compiles internal bundles
if (!process.env['NEXT_PRIVATE_LOCAL_WEBPACK']) {
  logStartupBanner();
}

/**
 * PostHog rewrites are required for the PostHog integration to work.
 *
 * In our production deployment we are using traefik as the reverse proxy
 * redirects to PostHog are directly handled by traefik and will never
 * reach the Next.js server. We keep these rewrites here for development
 * and testing purposes.
 *
 */
const postHogRewrites = (): Rewrite[] => {
  return [
    {
      source: '/ingest/static/:path*',
      destination: 'https://eu-assets.i.posthog.com/static/:path*',
    },
    {
      source: '/ingest/:path*',
      destination: 'https://eu.i.posthog.com/:path*',
    },
    {
      source: '/api/ingest/static/:path*',
      destination: 'https://eu-assets.i.posthog.com/static/:path*',
    },
    {
      source: '/api/ingest/:path*',
      destination: 'https://eu.i.posthog.com/:path*',
    },
  ];
};

const nextConfig: NextConfig = {
  output: 'standalone',
  skipTrailingSlashRedirect: true,
  serverExternalPackages: ['pdfkit', 'pdfkit-table'],
  productionBrowserSourceMaps: true,
  transpilePackages: ['@t3-oss/env-nextjs', '@t3-oss/env-core'],
  poweredByHeader: false,
  reactStrictMode: true,
  // `pnpm build` checks the types with TypeScript 7 before it calls `next build`, which would use
  // the slower TypeScript 6 that ESLint needs.
  typescript: { ignoreBuildErrors: true },
  cacheComponents: true,

  /**
   * Off until vercel/next.js#99675 is fixed in a release (fix: vercel/next.js#100005). With it on,
   * a `prefetch={true}` link to `/` makes Next.js record that `[[...slugs]]` index page as not
   * depending on `slugs`, and every client navigation to another CMS page shows the homepage
   * under the new URL without asking the server. e2e/cms-page-navigation.spec.ts covers
   * it; run it against a production build before turning this back on (#2339).
   */
  partialPrefetching: false,

  /**
   * Our production deployment uses traefik as the reverse proxy and nginx for serving / caching
   * static files. We compress the response in nginx to save CPU cycles on the Next.js server.
   */
  compress: false,

  /**
   * React writes the font preloads of `next/font` into `<head>`, never into a `Link` header. With
   * the default 6000 bytes it sends them as a header, and Next.js stores that header with the
   * cached shell. A shell renewed after a client-side navigation keeps none of it
   * (vercel/next.js#98600) while React counts the fonts as sent, so the page loses its font
   * preload until the next deployment and paints in the fallback font first.
   */
  reactMaxHeadersLength: 0,

  ...(process.env['NODE_ENV'] !== 'development' && {
    cacheHandlers: {
      default: require.resolve('./src/cache-handlers/default.cjs'),
      // Next.js replaces only the kinds named here. Without this entry, `'use cache: remote'` would
      // be stored in Next's in-process memory instead of Redis, and the other replica would never
      // see its tag flushes.
      remote: require.resolve('./src/cache-handlers/default.cjs'),
    },
    // Next.js's file system cache for the page shells, which also takes in the tag flushes of the
    // other replica. See `src/cache-handlers/incremental.ts`.
    cacheHandler: require.resolve('./src/cache-handlers/incremental.cjs'),
    // Without it, a page of one build decodes Flight responses of the other while a release
    // rolls, and runs their chunks. See `@/deployment-id`.
    deploymentId,
  }),

  // enable react compiler for better error messages and performance
  reactCompiler: true,

  experimental: {
    /**
     * Lets the `instant()` e2e tests (e2e/instant-*.spec.ts) pause a navigation of a production
     * build at what was prefetched. Only a test build sets EXPOSE_TESTING_API=1, see
     * instant-nav.rig.md; the Dockerfile and the konekta build never do, so no deployment exposes it.
     */
    exposeTestingApiInProductionBuild: process.env['EXPOSE_TESTING_API'] === '1',
    useOffline: true,
    optimizePackageImports: [
      'lucide-react',
      '@headlessui/react',
      '@tanstack/react-query',
      '@icons-pack/react-simple-icons',
      'date-fns',
    ],
    // a little above MAX_UPLOAD_REQUEST_BYTES in payload-cms/utils/upload-size-limit.ts, so the proxy passes an upload whole
    proxyClientMaxBodySize: '110mb',
    serverActions: {
      // The admin panel sends its form state through a server action, below 1 MB even for the longest
      // pages. Files stay out of it, see payload-cms/components/form-state-without-files.tsx.
      bodySizeLimit: '4mb',
    },
    authInterrupts: true,

    // enable server source maps for better error tracking
    serverSourceMaps: true,

    staleTimes: {
      dynamic: 0, // this must be set to 0 for payload to work correctly
      static: 300, // 5 minutes for static pages, default
    },
  },

  logging: {
    fetches: { fullUrl: true },

    // Forward browser logs to the terminal for easier debugging
    browserToTerminal: true,
  },
  images: {
    minimumCacheTTL: optimizedImageMinimumCacheTTL,
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'www.cevi.ch',
        port: '',
      },
      {
        protocol: 'https',
        hostname: 'conveniat27.ch',
        port: '',
      },
      {
        protocol: 'https',
        hostname: 'conveniat27.cevi.tools',
        port: '',
      },
      ...(process.env['APP_HOST_URL']
        ? [
            {
              protocol: new URL(process.env['APP_HOST_URL']).protocol.replace(':', '') as
                'http' | 'https',
              hostname: new URL(process.env['APP_HOST_URL']).hostname,
              port: new URL(process.env['APP_HOST_URL']).port,
            },
          ]
        : []),
    ],
  },

  rewrites: () => {
    return {
      beforeFiles: [
        {
          source: '/manifest.json',
          destination: '/manifest.webmanifest',
        },
      ],
      afterFiles: [...postHogRewrites()],
    };
  },
  headers: () => [
    ...cachingHeaders(),
    ...securityHeaders({ isProductionBuild: process.env['NODE_ENV'] === 'production' }),
  ],
};

const payloadConfig = withPayload(nextConfig, { devBundleServerPackages: false });

const config: NextConfig = {
  ...payloadConfig,
  headers: async () => limitClientHintsToAdminPanel((await payloadConfig.headers?.()) ?? []),
};

export default process.env['POSTHOG_API_KEY']
  ? withPostHogConfig(config, {
      personalApiKey: process.env['POSTHOG_API_KEY'],
      projectId: process.env['POSTHOG_PROJECT_ID'] ?? '',
      host: 'https://eu.posthog.com',
      sourcemaps: {
        deleteAfterUpload: false,
      },
    })
  : config;
