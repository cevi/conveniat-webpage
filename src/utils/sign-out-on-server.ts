import { Cookie } from '@/types/types';
import { getOrCreateDeviceId } from '@/utils/device-id';
import { fetchSessionVerdict } from '@/utils/session-verdict';
import Cookies from 'js-cookie';
import { signOut } from 'next-auth/react';

/** Longer than a replica trusts its last look at the session, see `isSessionRevoked`. */
const SIGNING_OUT_MS = 5 * 60 * 1000;

let isSignOutRequested = false;

/**
 * Whether somebody on this page asked to sign out, and it has not failed. A request still on its
 * way is then answered with a 401, which looks like an expired session but is their logout.
 */
export const isSigningOut = (): boolean => isSignOutRequested;

/**
 * Signs out on the server, which ends this device's push subscriptions with the same request: a
 * subscription outlives the session, so a shared phone would keep receiving the previous user's
 * chats. As one request, a sign out that never arrives leaves push as it was, and one that
 * arrives releases the device even if its answer is lost. next-auth's `signOut` takes no
 * parameters of ours, so the device id travels in a cookie.
 *
 * Whether it worked is the server's word. `signOut` rejects when only the answer was lost, and
 * resolves without having signed out when its CSRF token did not load. Until the server says that
 * nobody is signed in any more the cookie stays for a few minutes, across a restart of the app
 * too, and makes every replica look the session up instead of trusting its memory.
 *
 * @throws when the session goes on, or when the server cannot be asked after a failed sign out
 */
export const signOutOnServer = async (): Promise<void> => {
  let hasFailed = false;
  let failure: unknown;
  isSignOutRequested = true;
  Cookies.set(Cookie.SIGNING_OUT_DEVICE, getOrCreateDeviceId(), {
    expires: new Date(Date.now() + SIGNING_OUT_MS),
    sameSite: 'strict',
  });
  try {
    await signOut({ redirect: false });
  } catch (error) {
    hasFailed = true;
    failure = error;
  }

  const verdict = await fetchSessionVerdict();
  if (verdict === 'expired') Cookies.remove(Cookie.SIGNING_OUT_DEVICE);
  if (verdict === 'valid' || (hasFailed && verdict === undefined)) {
    isSignOutRequested = false;
    throw new Error('The sign out did not reach the server', { cause: failure });
  }
};
