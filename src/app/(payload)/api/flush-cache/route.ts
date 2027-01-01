import { hasAccessToThisUser, Roles } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { auth } from '@/utils/auth';
import { isFromThisSite, isValidNextAuthUser } from '@/utils/auth-helpers';
import { createLogger } from '@/utils/server-logger';
import { revalidateTag } from 'next/cache';

const logger = createLogger('api:flush-cache');

/**
 * Flushes all cached data from Next.js flush-cache. A POST, so that a link cannot trigger it, and
 * only from a page of this site, because it reads the login cookie through Auth.js and not through
 * Payload's auth strategy, which checks that for the REST API.
 */
const POST = async (request: Request): Promise<Response> => {
  if (!isFromThisSite(request.headers, request.method)) {
    logger.warn('Refused to flush the cache for a page of another site', {
      'http.request.header.origin': request.headers.get('origin'),
    });
    return new Response('Forbidden', { status: 403 });
  }

  // get user session
  const session = await auth();
  if (!session) return new Response('No valid session found!', { status: 401 });

  // check user exists
  const user = isValidNextAuthUser(session.user) ? session.user : undefined;
  if (!user) return new Response('No valid user found!', { status: 401 });

  const isAuthenticated = hasAccessToThisUser({
    user: user,
    requiredRoles: [Roles.FullAdmin],
  });

  if (!isAuthenticated) {
    return new Response('Not authenticated', { status: 401 });
  }

  // flush all pages in nextjs
  try {
    revalidateTag('payload', 'max');
  } catch (error) {
    logger.error('Failed to flush the cache', { error });
    return new Response('Failed to flush flush-cache', { status: 500 });
  }

  return new Response('Cache flushed successfully', { status: 200 });
};

export { POST };
