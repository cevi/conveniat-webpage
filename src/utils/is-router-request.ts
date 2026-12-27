/**
 * Whether `request` was sent by the App Router: a prefetch, a soft navigation, a refresh or a
 * Server Function call, as opposed to a page load by the browser.
 *
 * Next.js strips the `RSC` and `Next-Router-Prefetch` headers before the proxy runs, and a
 * prefetch and a soft navigation look the same here. What is left is a header the router adds to
 * each of its requests: `x-deployment-id` in a production build, see `@/config/deployment-id`,
 * and `x-nextjs-request-id` in `next dev`, which has no deployment id.
 *
 * @param request the request the proxy or a route handler received
 * @returns true when the router sent the request
 */
export const isRouterRequest = (request: Request): boolean =>
  request.headers.has('x-deployment-id') || request.headers.has('x-nextjs-request-id');
