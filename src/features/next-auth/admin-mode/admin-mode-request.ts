import { environmentVariables } from '@/config/environment-variables';
import { redis } from '@/lib/db/redis';
import { createLogger } from '@/utils/server-logger';
import { cookies } from 'next/headers';
import { randomBytes } from 'node:crypto';

/*
Admin mode starts with a Cevi.DB login that the admin panel asked for. Before it sends the
browser to Cevi.DB, the login page asks the server for a request: a random value, kept in Redis
and in a cookie of that browser for five minutes. The callback of the login that follows opens
admin mode only when both are there, and uses the request up. A browser without a session gets
its app session and admin mode from that one login.

Within five minutes, like GitLab's admin mode: long enough to type a password, short enough that
a request left behind does not turn a later login from the app into admin mode.
*/

const logger = createLogger('admin-mode');

const COOKIE_NAME = 'admin_mode_request';
const KEY_PREFIX = 'auth:admin-mode-request:';
const REQUEST_SECONDS = 5 * 60;

const cookieAttributes = (maxAge: number): string => {
  const secure = environmentVariables.APP_HOST_URL.startsWith('https:') ? '; Secure' : '';
  return `Path=/api/auth; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure}`;
};

/**
 * Keeps a new request for admin mode and answers with the cookie that carries it. Fails when
 * Redis cannot keep it: admin mode then cannot start, and the login page says so.
 */
export const createAdminModeRequest = async (): Promise<string> => {
  const value = randomBytes(32).toString('base64url');
  await redis.set(`${KEY_PREFIX}${value}`, '1', 'EX', REQUEST_SECONDS);
  return `${COOKIE_NAME}=${value}; ${cookieAttributes(REQUEST_SECONDS)}`;
};

/**
 * Whether the login whose callback this is was started to open admin mode, which uses the
 * request up. Anything missing, used or unreadable is a login without admin mode.
 */
export const takeAdminModeRequest = async (): Promise<boolean> => {
  let value: string | undefined;
  try {
    const cookieStore = await cookies();
    value = cookieStore.get(COOKIE_NAME)?.value;
    if (value === undefined) return false;
    cookieStore.delete({ name: COOKIE_NAME, path: '/api/auth' });
  } catch {
    // outside a request, or where cookies cannot be set
    if (value === undefined) return false;
  }
  try {
    return (await redis.getdel(`${KEY_PREFIX}${value}`)) === '1';
  } catch (error: unknown) {
    logger.error('Could not read a request for admin mode, the login goes on without it', {
      error,
    });
    return false;
  }
};
