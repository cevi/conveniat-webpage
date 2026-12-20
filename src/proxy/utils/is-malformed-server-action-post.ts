import { isExcludedFromPathRewrites } from '@/proxy/utils/is-excluded-from-path-rewrites';
import { mightBeServerReferenceId } from 'next/dist/shared/lib/server-reference-info';
import type { NextRequest } from 'next/server';

/**
 * Checks whether a POST to a page route names a Server Function id that cannot exist.
 *
 * Every Server Function call our client makes sends the id Next.js generated for it in the
 * `next-action` header, and Next.js itself treats an id of the wrong shape as an invalid request
 * (`mightBeServerReferenceId`). Exploit scanners post to `/` with `next-action: x`. Next.js then
 * either fails its CSRF check ("Invalid Server Actions request.") or renders the not-found tree
 * against the postponed state of the prerendered page, which throws "Couldn't find all resumable
 * slots by key/index during replaying". Both are reported as server errors, although no request
 * of ours was involved (#2929, #2949, #2953, #2954).
 *
 * The Payload admin panel and the API routes are excluded from path rewrites and left alone here.
 *
 * @param request - The incoming request.
 * @returns `true` if the request should be rejected before Next.js handles the action.
 */
export const isMalformedServerActionPost = (request: NextRequest): boolean => {
  if (request.method !== 'POST') return false;

  const actionId = request.headers.get('next-action');
  if (actionId === null || mightBeServerReferenceId(actionId)) return false;

  return !isExcludedFromPathRewrites(request);
};
