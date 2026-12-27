/**
 * The servers a browser may load from, by what the page needs them for. A block or library that
 * loads from another server belongs here, or it stays empty once the policy blocks.
 */
const YOUTUBE = 'https://www.youtube.com';
const INSTAGRAM = 'https://www.instagram.com';
const LOKALHELDEN = 'https://www.lokalhelden.ch';
/** The map style names `vectortiles.geo.admin.ch`, its tile list the numbered hosts next to it. */
const SWISSTOPO = 'https://*.geo.admin.ch';
const QR_CODE_BACKEND = 'https://backend.qr.cevi.tools';

interface ContentSecurityPolicyOptions {
  /** the origin a browser uploads to and reads signed files from */
  storageOrigin: string | undefined;
  /** React and the bundler evaluate strings in development, never in a production build */
  isProductionBuild: boolean;
}

const serialize = (directives: Record<string, (string | undefined)[]>): string =>
  Object.entries(directives)
    .map(([name, sources]) => [name, ...sources.filter((source) => source !== undefined)].join(' '))
    .join('; ');

/**
 * `'unsafe-inline'` for scripts is what Next.js needs without nonces, and a nonce rules out the
 * prerendered page shells. So the policy limits which servers code comes from and data goes to,
 * not inline code. zod tries `eval` once on every page and does without it, which shows as one
 * report per page.
 */
const sharedScriptSources = (isProductionBuild: boolean): (string | undefined)[] => [
  "'self'",
  "'unsafe-inline'",
  isProductionBuild ? undefined : "'unsafe-eval'",
];

/** The policy of the public site and the app. */
export const siteContentSecurityPolicy = ({
  storageOrigin,
  isProductionBuild,
}: ContentSecurityPolicyOptions): string =>
  serialize({
    'default-src': ["'self'"],
    'script-src': [...sharedScriptSources(isProductionBuild), YOUTUBE, INSTAGRAM, LOKALHELDEN],
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:', storageOrigin, LOKALHELDEN],
    'connect-src': ["'self'", storageOrigin, SWISSTOPO, QR_CODE_BACKEND, LOKALHELDEN],
    'frame-src': ["'self'", YOUTUBE, INSTAGRAM],
    'worker-src': ["'self'", 'blob:'],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
  });

/**
 * The policy of the admin panel, which draws maps but shows no embeds. Payload loads the editor of
 * its own JSON and code fields from cdn.jsdelivr.net, which is left out: whoever can inject a
 * script could load any package from there. Our JSON fields bring a component of their own.
 */
export const adminContentSecurityPolicy = ({
  storageOrigin,
  isProductionBuild,
}: ContentSecurityPolicyOptions): string =>
  serialize({
    'default-src': ["'self'"],
    'script-src': sharedScriptSources(isProductionBuild),
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:', storageOrigin],
    'connect-src': ["'self'", storageOrigin, SWISSTOPO, QR_CODE_BACKEND],
    'frame-src': ["'self'"],
    'worker-src': ["'self'", 'blob:'],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
  });
