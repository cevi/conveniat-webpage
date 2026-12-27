import type { Header } from 'next/dist/lib/load-custom-routes';
// next.config.ts loads this file through its own loader, which looks for `@/content-security-policy`
// in the project root from here.
// eslint-disable-next-line no-relative-import-paths/no-relative-import-paths
import { adminContentSecurityPolicy, siteContentSecurityPolicy } from './content-security-policy';

/** One day. Host-only, so it promises nothing for sibling subdomains. */
const STRICT_TRANSPORT_SECURITY = 'max-age=86400';

/**
 * The browser security headers of every response.
 *
 * Framing stays open to the same origin: the admin panel frames the live preview, the version
 * compare and the bill PDFs.
 *
 * Strict-Transport-Security is for a production build only. Browsers ignore it over plain http,
 * which keeps such a build usable on localhost.
 */
export const securityHeaders = ({
  isProductionBuild,
  storageOrigin,
}: {
  isProductionBuild: boolean;
  storageOrigin?: string | undefined;
}): Header[] => {
  const policyOptions = { isProductionBuild, storageOrigin };

  return [
    {
      source: '/:path*',
      headers: [
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ...(isProductionBuild
          ? [{ key: 'Strict-Transport-Security', value: STRICT_TRANSPORT_SECURITY }]
          : []),
      ],
    },
    {
      // Next.js drops a Route Handler's own header when one of the same name is set here. Under
      // /api that would remove the policy of the approval page and the `script-src 'none'` Payload
      // sends with an uploaded SVG. X-Frame-Options covers framing there.
      source: '/((?!api/).*)',
      headers: [{ key: 'Content-Security-Policy', value: "frame-ancestors 'self'" }],
    },
    // Report-only: the browser console names what these would block, and nothing is blocked.
    // The service worker gets none, since it fetches on behalf of every page.
    {
      source: '/((?!api/|admin(?:/|$)|sw[.]js$).*)',
      headers: [
        {
          key: 'Content-Security-Policy-Report-Only',
          value: siteContentSecurityPolicy(policyOptions),
        },
      ],
    },
    {
      source: '/admin/:path*',
      headers: [
        {
          key: 'Content-Security-Policy-Report-Only',
          value: adminContentSecurityPolicy(policyOptions),
        },
      ],
    },
  ];
};
