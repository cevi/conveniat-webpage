import { securityHeaders } from '@/security-headers';
import { modifyRouteRegex } from 'next/dist/lib/redirect-status';
import { getPathMatch } from 'next/dist/shared/lib/router/utils/path-match';

/** The headers a path gets, matched the way Next.js matches a `source`. */
const allHeadersFor = (path: string, isProductionBuild = false): Record<string, string> =>
  Object.fromEntries(
    securityHeaders({ isProductionBuild })
      .filter(
        ({ source }) =>
          getPathMatch(source, { strict: true, regexModifier: (regex) => modifyRouteRegex(regex) })(
            path,
          ) !== false,
      )
      .flatMap(({ headers }) => headers.map(({ key, value }) => [key, value])),
  );

const REPORT_ONLY = 'Content-Security-Policy-Report-Only';

/** The headers a path gets without the report-only policy, which has tests of its own. */
const headersFor = (path: string, isProductionBuild = false): Record<string, string> => {
  const headers = allHeadersFor(path, isProductionBuild);
  delete headers[REPORT_ONLY];
  return headers;
};

describe('securityHeaders', () => {
  it.each(['/', '/admin', '/admin/login', '/fr/apinette', '/entrypoint', '/sw.js'])(
    'lets only the same origin frame %s',
    (path) => {
      expect(headersFor(path)).toEqual({
        'Content-Security-Policy': "frame-ancestors 'self'",
        'X-Frame-Options': 'SAMEORIGIN',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
      });
    },
  );

  it.each(['/api/access', '/api/form-submissions/approve', '/api/images/file/logo.svg'])(
    'leaves the Content-Security-Policy of %s to its route',
    (path) => {
      expect(headersFor(path)).toEqual({
        'X-Frame-Options': 'SAMEORIGIN',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
      });
    },
  );

  it('sends a host-only Strict-Transport-Security from a production build', () => {
    expect(headersFor('/', true)['Strict-Transport-Security']).toBe('max-age=86400');
    expect(headersFor('/api/access', true)['Strict-Transport-Security']).toBe('max-age=86400');
  });

  it.each(['/', '/kontakt', '/app/map', '/fr/administration'])(
    'reports on %s with the policy of the site',
    (path) => {
      expect(allHeadersFor(path)[REPORT_ONLY]).toContain('https://www.youtube.com');
    },
  );

  it.each(['/admin', '/admin/login', '/admin/collections/forms'])(
    'reports on %s with the policy of the admin panel',
    (path) => {
      expect(allHeadersFor(path)[REPORT_ONLY]).toContain("frame-src 'self';");
      expect(allHeadersFor(path)[REPORT_ONLY]).not.toContain('https://www.youtube.com');
    },
  );

  it.each(['/api/access', '/sw.js'])('reports nothing on %s', (path) => {
    expect(allHeadersFor(path)).not.toHaveProperty([REPORT_ONLY]);
  });
});
