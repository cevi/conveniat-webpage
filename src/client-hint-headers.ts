import type { Header } from 'next/dist/lib/load-custom-routes';

/**
 * Narrows the client hint headers of `withPayload` to the admin panel, the only reader of the
 * hint: Payload picks the theme of a first visit with it.
 *
 * `Critical-CH` makes Chrome request a page again when the first request came without the hint. On
 * every path, the server would render each first visit to the website and the app twice.
 */
export const limitClientHintsToAdminPanel = (headers: Header[]): Header[] =>
  headers.map((entry) =>
    entry.headers.some(({ key }) => key === 'Critical-CH')
      ? { ...entry, source: '/admin/:path*' }
      : entry,
  );
