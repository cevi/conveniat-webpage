import { serwist } from '@serwist/next/config';
import { findOnlineOnlyFiles } from './src/features/service-worker/build/online-only-files.ts';

const BUILD_DIRECTORY = '.next';

const onlineOnlyFiles = findOnlineOnlyFiles(BUILD_DIRECTORY);

/**
 * Config file for the serwist service worker.
 * @see https://serwist.pages.dev/docs/next
 */
export default await serwist({
  swSrc: 'src/features/service-worker/sw.ts',
  swDest: 'public/sw.js',
  precachePrerendered: false,
  // Serwist's default, written out because it keeps the HEIC decoder (about 3 MB,
  // `public/heic-to-*.js`, see `loadHeicDecoder`) out of the precache: every phone would
  // download it on install, and only a HEIC that the browser cannot open needs it.
  maximumFileSizeToCacheInBytes: 2 * 1024 * 1024,
  globIgnores: [
    '**/node_modules/**/*',
    '**/admin-block-images/**/*',
    // the unversioned copy only serves tabs opened before the worker URL was versioned (#2257)
    '**/maplibre-gl-worker.js',
    // read from disk by the PDF renderers only; the browser loads Montserrat through next/font
    '**/fonts/**/*',
    // put in place of the real icons by the build of a test environment
    '**/dev-icons/**/*',
    // the system asks for these itself, when the app is installed or opens a link
    '**/screenshots/**/*',
    '**/apple-app-site-association',
    // only on PDFs and in mails
    '**/logo-conveniat27.png',
  ],
  // `entry.url` is still the path of the file on disk here
  manifestTransforms: [
    (entries) => ({
      manifest: entries.filter(
        (entry) => !onlineOnlyFiles.has(entry.url.slice(`${BUILD_DIRECTORY}/`.length)),
      ),
      warnings: [],
    }),
  ],
  esbuildOptions: {
    define: {
      // Unlike Next's compiler, the standalone serwist build does not inline
      // env variables, and a service worker has no `process` global — any
      // surviving `process.env` access crashes the whole worker at evaluation
      // time (#1492). Inline the public env so such accesses resolve to a
      // value (or undefined) at build time instead.
      'process.env': JSON.stringify({
        ...Object.fromEntries(
          Object.entries(process.env).filter(([key]) => key.startsWith('NEXT_PUBLIC_')),
        ),
        NODE_ENV: process.env.NODE_ENV ?? 'production',
      }),
    },
  },
});
