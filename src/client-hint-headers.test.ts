import { limitClientHintsToAdminPanel } from '@/client-hint-headers';
import { withPayload } from '@payloadcms/next/withPayload';
import type { Header } from 'next/dist/lib/load-custom-routes';
import { modifyRouteRegex } from 'next/dist/lib/redirect-status';
import { getPathMatch } from 'next/dist/shared/lib/router/utils/path-match';

/** The entries of the real `withPayload`, narrowed. */
const entriesOf = async (poweredByHeader: boolean): Promise<Header[]> => {
  const config = withPayload({
    poweredByHeader,
    headers: () => [{ source: '/:path*', headers: [{ key: 'X-Own', value: 'kept' }] }],
  });
  return limitClientHintsToAdminPanel((await config.headers?.()) ?? []);
};

/** The headers a path gets, matched the way Next.js matches a `source`. */
const headersFor = async (path: string): Promise<Record<string, string>> => {
  const entries = await entriesOf(true);
  return Object.fromEntries(
    entries
      .filter(
        ({ source }) =>
          getPathMatch(source, { strict: true, regexModifier: (regex) => modifyRouteRegex(regex) })(
            path,
          ) !== false,
      )
      .flatMap(({ headers }) => headers.map(({ key, value }) => [key, value])),
  );
};

const OTHER_HEADERS = { 'X-Own': 'kept', 'X-Powered-By': 'Next.js, Payload' };

describe('limitClientHintsToAdminPanel', () => {
  it.each(['/admin', '/admin/login', '/admin/collections/forms'])(
    'asks for the colour scheme on %s, without a repeated navigation',
    async (path) => {
      expect(await headersFor(path)).toEqual({
        ...OTHER_HEADERS,
        'Accept-CH': 'Sec-CH-Prefers-Color-Scheme',
        Vary: 'Sec-CH-Prefers-Color-Scheme',
      });
    },
  );

  it.each(['/', '/fr/apinette', '/app/chat/abc', '/login', '/api/auth/session', '/administration'])(
    'asks for no hint on %s and keeps the other headers',
    async (path) => {
      expect(await headersFor(path)).toEqual(OTHER_HEADERS);
    },
  );

  it('leaves no entry without headers, which Next.js refuses', async () => {
    const entries = await entriesOf(false);
    expect(entries.filter(({ headers }) => headers.length === 0)).toEqual([]);
  });
});
