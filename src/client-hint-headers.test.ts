import { limitClientHintsToAdminPanel } from '@/client-hint-headers';
import { withPayload } from '@payloadcms/next/withPayload';
import { modifyRouteRegex } from 'next/dist/lib/redirect-status';
import { getPathMatch } from 'next/dist/shared/lib/router/utils/path-match';

/** The headers a path gets from the real `withPayload`, matched the way Next.js matches them. */
const headersFor = async (path: string): Promise<Record<string, string>> => {
  const config = withPayload({
    poweredByHeader: false,
    headers: () => [{ source: '/:path*', headers: [{ key: 'X-Own', value: 'kept' }] }],
  });
  const headers = limitClientHintsToAdminPanel((await config.headers?.()) ?? []);

  return Object.fromEntries(
    headers
      .filter(
        ({ source }) =>
          getPathMatch(source, { strict: true, regexModifier: (regex) => modifyRouteRegex(regex) })(
            path,
          ) !== false,
      )
      .flatMap((entry) => entry.headers.map(({ key, value }) => [key, value])),
  );
};

describe('limitClientHintsToAdminPanel', () => {
  it.each(['/admin', '/admin/login', '/admin/collections/forms'])(
    'asks for the colour scheme on %s',
    async (path) => {
      expect(await headersFor(path)).toEqual({
        'X-Own': 'kept',
        'Accept-CH': 'Sec-CH-Prefers-Color-Scheme',
        'Critical-CH': 'Sec-CH-Prefers-Color-Scheme',
        Vary: 'Sec-CH-Prefers-Color-Scheme',
      });
    },
  );

  it.each(['/', '/fr/apinette', '/app/chat/abc', '/login', '/api/auth/session', '/administration'])(
    'asks for no hint on %s',
    async (path) => {
      expect(await headersFor(path)).toEqual({ 'X-Own': 'kept' });
    },
  );
});
