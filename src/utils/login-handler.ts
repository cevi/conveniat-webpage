import { flushPersonalData } from '@/lib/flush-personal-data';
import { Cookie } from '@/types/types';
import Cookies from 'js-cookie';
import { getCsrfToken, getProviders, signIn, signOut } from 'next-auth/react';

/**
 * Initiates the OAuth login flow with Cevi.DB (Hitobito).
 * Note: signIn() triggers a browser redirect, so this function
 * won't actually complete - the browser navigates away.
 *
 * `signIn()` also navigates when our server does not answer, to an error page of that same
 * server. So the server is asked first, and without an answer the page stays where it is.
 *
 * @param onUnreachable called when the login could not start
 */
export const handleLogin = (callbackUrl?: string, onUnreachable?: () => void): void => {
  const startLogin = async (): Promise<void> => {
    const [providers, csrfToken] = await Promise.all([getProviders(), getCsrfToken()]);
    if (!providers || csrfToken === '') throw new Error('The server does not answer.');
    await signIn('cevi-db', callbackUrl ? { callbackUrl } : undefined);
  };

  startLogin().catch((error: unknown) => {
    console.error('Login error', error);
    onUnreachable?.();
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
