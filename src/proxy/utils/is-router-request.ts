import type { NextRequest } from 'next/server';

/**
 * Whether `request` was sent by the App Router: a prefetch, a soft navigation, a refresh or a
 * Server Function call, as opposed to a page load by the browser.
 *
 * Next.js strips the `RSC` and `Next-Router-Prefetch` headers before the proxy runs, so the
 * `x-deployment-id` the router adds to each of its requests is what is left to tell them apart.
 * Every build has a deployment id, see `@/config/deployment-id`. A prefetch and a soft navigation
 * look the same here.
 *
 * @param request the request the proxy handles
 * @returns true when the router sent the request
 */
export const isRouterRequest = (request: NextRequest): boolean =>
  request.headers.has('x-deployment-id');
