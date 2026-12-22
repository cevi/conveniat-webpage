import { deploymentSkewProxy } from '@/proxy/deployment-skew-proxy';
import { designRewriteProxy } from '@/proxy/design-rewrite-proxy';
import { i18nProxy } from '@/proxy/i18n-proxy';
import { pageStatusProxy } from '@/proxy/page-status-proxy';
import { forwardRequestHeaders, proxyChain } from '@/proxy/proxy-chain';

import type { ProxyModule } from '@/proxy/types';
import { isCrossOriginActionPost } from '@/proxy/utils/is-cross-origin-action-post';
import { isExcludedFromPathRewrites } from '@/proxy/utils/is-excluded-from-path-rewrites';
import { isMalformedServerActionPost } from '@/proxy/utils/is-malformed-server-action-post';
import { isUnhandledMultipartPost } from '@/proxy/utils/is-unhandled-multipart-post';
import { rememberRequestSession } from '@/proxy/utils/request-session';
import { rotateSessionToken } from '@/proxy/utils/rotate-session-token';
import { NextResponse } from 'next/server';

/**
 * Answers posts to page routes that cannot be Server Function calls: multipart bodies without a
 * `next-action` header, and any post whose `next-action` is not a Server Function id.
 *
 * Next.js handles both itself and fails inside its own code before any route code runs, so a
 * scanner probing a page URL shows up as a server error. Runs first so nothing else in the
 * chain, in particular the session token rotation, does work for such a request.
 */
const rejectUnhandledFormPosts: ProxyModule = (next) => {
  return async (request, event, response) => {
    if (isUnhandledMultipartPost(request) || isMalformedServerActionPost(request)) {
      return new NextResponse('Bad Request', { status: 400 });
    }
    return next(request, event, response);
  };
};

/**
 * Answers Server Function calls whose origin does not belong to this deployment.
 *
 * Next.js refuses them as CSRF attempts and reports the refusal as a 500, so the request
 * shows up as an application error although no action ran. Answering with the 403 the
 * refusal actually means keeps that out of the render pipeline and out of the error rate.
 */
const rejectCrossOriginActionPosts: ProxyModule = (next) => {
  return async (request, event, response) => {
    if (isCrossOriginActionPost(request)) {
      return new NextResponse('Forbidden', { status: 403 });
    }
    return next(request, event, response);
  };
};

const authSessionProxy: ProxyModule = (next) => {
  return async (request, event, response) => {
    // We want auth() to run for most paths (including /admin and /api),
    // but not for purely static assets to save overhead.
    const { pathname } = request.nextUrl;
    const isStaticAsset =
      /\.(png|webp|ico|svg|webmanifest|xml|txt|jpg|jpeg|gif|js|map|json|css|ttf)$/i.test(
        pathname,
      ) ||
      pathname.startsWith('/imgs/') ||
      pathname.startsWith('/.well-known/') ||
      pathname === '/apple-app-site-association' ||
      pathname === '/sw.js' ||
      pathname === '/sw.js.map' ||
      pathname.startsWith('/serwist/');
    if (isStaticAsset) {
      return next(request, event, response);
    }

    // Check and propagate rotated token cookies
    rememberRequestSession(request, await rotateSessionToken(request, event, response));

    return next(request, event, response);
  };
};

const skipExcludedPaths: ProxyModule = (next) => {
  return async (request, _event, response) => {
    if (isExcludedFromPathRewrites(request)) return forwardRequestHeaders(request, response);
    return next(request, _event, response);
  };
};

const pathnameProxy: ProxyModule = (next) => {
  return async (request, _event, response) => {
    response.headers.set('x-pathname', request.nextUrl.pathname);
    return next(request, _event, response);
  };
};

export const proxy = proxyChain([
  { proxy: deploymentSkewProxy, name: 'deploymentSkew' },
  { proxy: rejectUnhandledFormPosts, name: 'rejectUnhandledFormPosts' },
  { proxy: rejectCrossOriginActionPosts, name: 'rejectCrossOriginActionPosts' },
  { proxy: authSessionProxy, name: 'authSession' },
  { proxy: skipExcludedPaths, name: 'skipExcludedPaths' },
  { proxy: pathnameProxy, name: 'pathname' },
  { proxy: i18nProxy, name: 'i18n' },
  { proxy: designRewriteProxy, name: 'designRewrite' },
  { proxy: pageStatusProxy, name: 'pageStatus' },
]);

export const config = {
  matcher: ['/((?!_next).*)'], // exclude _next routes
};
