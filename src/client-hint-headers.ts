import type { Header } from 'next/dist/lib/load-custom-routes';

const COLOR_SCHEME_HINT = 'Sec-CH-Prefers-Color-Scheme';

/**
 * Asks for the colour scheme hint on the admin panel only, its one reader: Payload renders the
 * panel in the theme the hint names. `withPayload` asks for it on every path.
 *
 * `Critical-CH` is left out. It makes Chrome start a navigation again when the first request came
 * without the hint, from its first URL, so the server renders the page twice and a login callback
 * could run twice. Without the hint, a script of Payload sets the theme before the first paint.
 */
export const limitClientHintsToAdminPanel = (headers: Header[]): Header[] => [
  ...headers
    .map((entry) => ({
      ...entry,
      headers: entry.headers.filter(({ value }) => value !== COLOR_SCHEME_HINT),
    }))
    // Next.js refuses an entry without headers
    .filter((entry) => entry.headers.length > 0),
  {
    source: '/admin/:path*',
    headers: [
      { key: 'Accept-CH', value: COLOR_SCHEME_HINT },
      { key: 'Vary', value: COLOR_SCHEME_HINT },
    ],
  },
];
