import { flushPersonalData } from '@/lib/flush-personal-data';
import type { AppRouter } from '@/trpc/routers/_app';
import { assignLocation } from '@/utils/assign-location';
import { isSigningOut } from '@/utils/sign-out-on-server';
import type { OperationLink, TRPCLink } from '@trpc/client';
import { observable } from '@trpc/server/observable';
import { signOut } from 'next-auth/react';

/** `/entrypoint` is excluded from the i18n rewrites, so it never carries a locale prefix. */
const ENTRYPOINT_PATH = '/entrypoint';

/**
 * The sign out under way, shared by every call refused in the meantime: a batch can hold several,
 * and `/entrypoint` itself talks to tRPC while syncing offline content, so an unauthenticated
 * call from there would otherwise reload the page in a loop.
 */
let signOutUnderWay: Promise<void> | undefined;

const leaveExpiredSession = async (): Promise<void> => {
  // During a logout this refusal can come before the logout's own cleanup, which the redirect
  // below cuts off, so it has to drop everything a logout drops.
  const isLogout = isSigningOut();
  flushPersonalData({ keepUnsentChatMessages: !isLogout, clearCachedPages: isLogout });
  try {
    await signOut({ redirect: false });
  } catch (error) {
    console.error('[TRPC] Sign out failed after an expired session:', error);
  }
  if (globalThis.location.pathname === ENTRYPOINT_PATH) {
    // already there - allow a later refusal to run the cleanup again
    signOutUnderWay = undefined;
  } else {
    assignLocation(ENTRYPOINT_PATH);
  }
};

const leaveOnRefusal: OperationLink<AppRouter> = ({ op, next }) =>
  observable((observer) =>
    next(op).subscribe({
      next: (value) => observer.next(value),
      complete: () => observer.complete(),
      error: (error) => {
        if (error.data?.code !== 'UNAUTHORIZED') {
          observer.error(error);
          return;
        }
        signOutUnderWay ??= leaveExpiredSession();
        void signOutUnderWay.finally(() => observer.error(error));
      },
    }),
  );

/**
 * Signs the user out and sends them to `/entrypoint` once the server answers a call with
 * `UNAUTHORIZED`. The call fails only after that, so no screen shows an error on the way out.
 *
 * It looks at each call and not at the status of the response: a batch that also holds a call
 * anybody may make is answered with a 207, which says nothing about the expired session.
 */
export const expiredSessionLink: TRPCLink<AppRouter> = () => leaveOnRefusal;
