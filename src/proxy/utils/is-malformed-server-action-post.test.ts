import { isMalformedServerActionPost } from '@/proxy/utils/is-malformed-server-action-post';
import type { NextRequest } from 'next/server';

const requestFor = (config: {
  pathname: string;
  method?: string;
  headers?: Record<string, string>;
}): NextRequest =>
  ({
    method: config.method ?? 'POST',
    nextUrl: { pathname: config.pathname },
    headers: new Headers(config.headers ?? {}),
  }) as unknown as NextRequest;

/** The shape of an id Next.js generates for a Server Function: 42 hex characters. */
const realActionId = '40c0ffee0123456789abcdef0123456789abcdef01';

describe('isMalformedServerActionPost', () => {
  /** What the scanners behind #2929, #2949, #2953 and #2954 send. */
  it.each(['application/x-www-form-urlencoded', 'multipart/form-data; boundary=x'])(
    'rejects a %s post to / with next-action: x',
    (contentType) => {
      expect(
        isMalformedServerActionPost(
          requestFor({
            pathname: '/',
            headers: { 'content-type': contentType, 'next-action': 'x' },
          }),
        ),
      ).toBe(true);
    },
  );

  it('accepts a Server Function call with a generated id', () => {
    expect(
      isMalformedServerActionPost(
        requestFor({
          pathname: '/de/app/chat',
          headers: { 'content-type': 'text/plain;charset=UTF-8', 'next-action': realActionId },
        }),
      ),
    ).toBe(false);
  });

  it('accepts a post without next-action', () => {
    expect(isMalformedServerActionPost(requestFor({ pathname: '/' }))).toBe(false);
  });

  it('accepts a GET with a malformed next-action', () => {
    expect(
      isMalformedServerActionPost(
        requestFor({ pathname: '/', method: 'GET', headers: { 'next-action': 'x' } }),
      ),
    ).toBe(false);
  });

  it.each(['/admin', '/api/trpc/chat.sendMessage'])('leaves %s to its own handler', (pathname) => {
    expect(
      isMalformedServerActionPost(requestFor({ pathname, headers: { 'next-action': 'x' } })),
    ).toBe(false);
  });
});
