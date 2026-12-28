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
const showLoginFailed = (callbackUrl: string | undefined): void => {
  const locale = getDocumentLocale();
  toast.error(loginFailedTranslation[locale], {
    id: 'login-failed',
    action: { label: tryAgainTranslation[locale], onClick: () => handleLogin(callbackUrl) },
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
 * @param onUnreachable called when the login could not start. The default is a toast, which a
 *   page outside the app shell does not have.
 */
export const handleLogin = (
  callbackUrl?: string,
  onUnreachable: () => void = () => showLoginFailed(callbackUrl),
): void => {
  // a second tap would have its requests cut off by the navigation of the first and report that
  if (isLoginStarting) return;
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
    await signIn('cevi-db', callbackUrl ? { callbackUrl } : undefined);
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
