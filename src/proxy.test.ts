import { proxy } from '@/proxy';
import type { Proxy, ProxyResponse } from '@/proxy/types';
import { rotateSessionToken } from '@/proxy/utils/rotate-session-token';
import type { NextFetchEvent, NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

jest.mock('@/proxy/utils/rotate-session-token', () => ({
  rotateSessionToken: jest.fn().mockResolvedValue(void 0),
}));

const isNewerBuildServing = jest.fn().mockResolvedValue(false);
jest.mock('@/lib/newest-build', () => ({
  isNewerBuildServing: (): unknown => isNewerBuildServing(),
  rolloutRefusalText: (): string => '',
}));

jest.mock('@/proxy/i18n-proxy', () => ({
  i18nProxy:
    (next: Proxy): Proxy =>
    (
      request: NextRequest,
      event_: NextFetchEvent,
      response: NextResponse,
    ): Promise<ProxyResponse> | ProxyResponse =>
      next(request, event_, response),
}));

jest.mock('@/proxy/design-rewrite-proxy', () => ({
  designRewriteProxy:
    (next: Proxy): Proxy =>
    (
      request: NextRequest,
      event_: NextFetchEvent,
      response: NextResponse,
    ): Promise<ProxyResponse> | ProxyResponse =>
      next(request, event_, response),
}));

describe('proxy - authSessionProxy', () => {
  const mockFetchEvent = {} as NextFetchEvent;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('leaves the refresh token to the newest build when it hands a write over', async () => {
    isNewerBuildServing.mockResolvedValueOnce(true);
    const request = {
      method: 'PATCH',
      nextUrl: new URL('https://konekta.ch/api/generic-page/1'),
      headers: new Headers({ 'x-can-hand-over': '1' }),
      cookies: { get: jest.fn() },
    } as unknown as NextRequest;

    const response = await proxy(request, mockFetchEvent, NextResponse.next());

    expect(response.status).toBe(503);
    expect(rotateSessionToken).not.toHaveBeenCalled();
  });

  it('skips session token rotation for /.well-known/ routes', async () => {
    const request = {
      nextUrl: new URL('https://konekta.ch/.well-known/apple-app-site-association'),
      headers: new Headers(),
      cookies: {
        set: jest.fn(),
      },
    } as unknown as NextRequest;

    const response = NextResponse.next();
    await proxy(request, mockFetchEvent, response);

    expect(rotateSessionToken).not.toHaveBeenCalled();
  });

  it('skips session token rotation for /apple-app-site-association route', async () => {
    const request = {
      nextUrl: new URL('https://konekta.ch/apple-app-site-association'),
      headers: new Headers(),
      cookies: {
        set: jest.fn(),
      },
    } as unknown as NextRequest;

    const response = NextResponse.next();
    await proxy(request, mockFetchEvent, response);

    expect(rotateSessionToken).not.toHaveBeenCalled();
  });

  it('skips session token rotation for static .json asset routes', async () => {
    const request = {
      nextUrl: new URL('https://konekta.ch/assetlinks.json'),
      headers: new Headers(),
      cookies: {
        set: jest.fn(),
      },
    } as unknown as NextRequest;

    const response = NextResponse.next();
    await proxy(request, mockFetchEvent, response);

    expect(rotateSessionToken).not.toHaveBeenCalled();
  });

  it('runs session token rotation for normal routes', async () => {
    const request = {
      nextUrl: new URL('https://konekta.ch/de/app/dashboard'),
      headers: new Headers(),
      cookies: {
        set: jest.fn(),
      },
    } as unknown as NextRequest;

    const response = NextResponse.next();
    await proxy(request, mockFetchEvent, response);

    expect(rotateSessionToken).toHaveBeenCalledWith(request, mockFetchEvent, expect.anything());
  });

  // Cevi.DB revokes a refresh token once its successor is used. A route that still read the old
  // cookie would refresh with the revoked one, be refused and end the session it was just given.
  it.each(['/api/auth/session', '/api/trpc/schedule.star.syncStars', '/admin', '/entrypoint'])(
    'hands a rotated session cookie on to %s',
    async (pathname) => {
      jest.mocked(rotateSessionToken).mockImplementationOnce((request_) => {
        request_.headers.set('cookie', 'authjs.session-token=rotated');
        return Promise.resolve(null);
      });
      const request = {
        nextUrl: new URL(`https://konekta.ch${pathname}`),
        url: `https://konekta.ch${pathname}`,
        headers: new Headers({ cookie: 'authjs.session-token=expired' }),
        cookies: { get: jest.fn(), set: jest.fn() },
      } as unknown as NextRequest;

      const result = await proxy(request, mockFetchEvent, NextResponse.next());

      expect(result.headers.get('x-middleware-override-headers')).toContain('cookie');
      expect(result.headers.get('x-middleware-request-cookie')).toBe(
        'authjs.session-token=rotated',
      );
    },
  );
});
