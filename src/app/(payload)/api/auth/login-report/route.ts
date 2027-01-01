import { environmentVariables } from '@/config/environment-variables';
import { reportLogin } from '@/features/next-auth/login-audit/login-report';
import { LOGIN_REPORT_PATH } from '@/features/next-auth/login-audit/login-report-token';
import { createLogger } from '@/utils/server-logger';
import config from '@payload-config';
import { getPayload } from 'payload';

const logger = createLogger('login-audit');

/**
 * The button of the "Warst du das nicht?" page. A form post, not a link, so that a mail scanner
 * that opens every link of a mail reports nothing. Answers by sending the browser back to the
 * page, which then says what happened.
 */
export const POST = async (request: Request): Promise<Response> => {
  const form = await request.formData().catch((): undefined => {});
  const token = form?.get('t');
  const search = new URLSearchParams({ t: typeof token === 'string' ? token : '' });
  try {
    const isKnown = await reportLogin(
      await getPayload({ config }),
      typeof token === 'string' ? token : undefined,
    );
    search.set('status', isKnown ? 'reported' : 'unknown');
  } catch (error: unknown) {
    logger.error('Could not report a login', { error });
    search.set('status', 'failed');
  }
  // behind the proxies the request names the container, not the site
  return Response.redirect(
    new URL(`${LOGIN_REPORT_PATH}?${search.toString()}`, environmentVariables.APP_HOST_URL),
    303,
  );
};
