import { toast } from '@/components/ui/toast';
import { flushPersonalData } from '@/lib/flush-personal-data';
import { Cookie } from '@/types/types';
import { getDocumentLocale } from '@/utils/foreground-notifications';
import { loginFailedTranslation, tryAgainTranslation } from '@/utils/shared-translations';
import Cookies from 'js-cookie';
import { getCsrfToken, getProviders, signIn, signOut } from 'next-auth/react';

/**
 * How long the login may take to leave for Cevi.DB before it counts as failed. It takes four
 * requests one after the other, and on a slow network each needs several seconds.
 */
const LOGIN_START_TIMEOUT_MS = 30_000;

/** Says on the current page that the login failed, with a way to try again. */
export const showLoginFailed = (retry: () => void): void => {
  const locale = getDocumentLocale();
  toast.error(loginFailedTranslation[locale], {
    id: 'login-failed',
    action: { label: tryAgainTranslation[locale], onClick: retry },
  });
};

let isLoginStarting = false;

/**
 * Starts the login with Cevi.DB (Hitobito). Every login button goes through here: `signIn()`
 * alone navigates away when our server does not answer, to an error page of that same server.
 * So the server is asked first, and without an answer the page stays where it is.
 *
 * A login that fails later, at Cevi.DB, ends on `/login`.
 *
 * @param callbackUrl where the login returns to; the open page if not given
 * @param onUnreachable called when the login could not start
 * @param options.adminMode starts admin mode with this login, see
 *   `src/features/next-auth/admin-mode`: the server keeps a request for it, and Cevi.DB asks for
 *   the password even when the browser is still logged in there
 * @returns whether this call started a login; false while another one is under way
 */
export const handleLogin = (
  callbackUrl: string | undefined,
  onUnreachable: () => void,
  { adminMode = false }: { adminMode?: boolean } = {},
): boolean => {
  // a second tap would have its requests cut off by the navigation of the first and report that
  if (isLoginStarting) return false;
  isLoginStarting = true;

  let hasTimedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      hasTimedOut = true;
      reject(new Error('The login did not start in time.'));
    }, LOGIN_START_TIMEOUT_MS);
  });

  const startLogin = async (): Promise<void> => {
    const [providers, csrfToken] = await Promise.all([getProviders(), getCsrfToken()]);
    if (hasTimedOut) return;
    if (!providers || csrfToken === '') throw new Error('The server does not answer.');
    if (adminMode) {
      const response = await fetch('/api/auth/admin-mode', { method: 'POST' });
      if (!response.ok) throw new Error('The server could not keep the request for admin mode.');
    }
    await signIn(
      'cevi-db',
      callbackUrl ? { callbackUrl } : undefined,
      adminMode ? { prompt: 'login' } : undefined,
    );
  };

  Promise.race([startLogin(), timeout])
    .catch((error: unknown) => {
      console.error('Login error', error);
      onUnreachable();
    })
    .finally(() => {
      clearTimeout(timer);
      isLoginStarting = false;
    });
  return true;
};

/**
 * Handles skipping the login flow.
 * Clears any existing login state and sets a cookie to remember the choice.
 */
export const handleSkipLogin = (): void => {
  // Clear any cached personal data from a previous session
  flushPersonalData();

  // Clear any existing auth state
  void signOut({ redirect: false }).catch((error: unknown) => {
    console.error('Sign-out error', error);
  });

  // Set skip auth cookie
  Cookies.set(Cookie.HAS_SKIPPED_AUTH, 'true', {
    expires: 730, // 2 years
  });
};

/**
 * Ends admin mode, and keeps the login of the app. Posts the session update the `jwt` callback
 * answers with a token without admin mode.
 *
 * @returns whether the server ended it
 */
export const endAdminMode = async (): Promise<boolean> => {
  const csrfToken = await getCsrfToken();
  if (csrfToken === '') return false;
  const response = await fetch('/api/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ csrfToken, data: { endAdminMode: true } }),
  });
  return response.ok;
};
