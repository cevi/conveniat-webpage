import { createAdminModeRequest } from '@/features/next-auth/admin-mode/admin-mode-request';
import { createLogger } from '@/utils/server-logger';

const logger = createLogger('admin-mode');

/**
 * Asked by the admin panel right before it sends the browser to the Cevi.DB login that starts
 * admin mode, see `admin-mode-request.ts`. Answers with the cookie of the request, or 503 when
 * it cannot be kept.
 */
export const POST = async (): Promise<Response> => {
  try {
    const cookie = await createAdminModeRequest();
    return new Response(undefined, {
      status: 204,
      headers: { 'Set-Cookie': cookie, 'Cache-Control': 'no-store' },
    });
  } catch (error: unknown) {
    logger.error('Could not keep a request for admin mode', { error });
    return new Response(undefined, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
};
