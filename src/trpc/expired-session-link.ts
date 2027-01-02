import { flushPersonalData, markPersonalDataFlushed } from '@/lib/flush-personal-data';
import { readPreference } from '@/lib/preferences';
import type { AppRouter } from '@/trpc/routers/_app';
import { assignLocation } from '@/utils/assign-location';
import { expiredSessionEntrypoint } from '@/utils/expired-session-entrypoint';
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

/**
 * Whether this page is leaving an expired session. It stays so once the redirect has started: what
 * the page still holds belongs to that session.
 */
export const isLeavingExpiredSession = (): boolean => signOutUnderWay !== undefined;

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
    // Already there: what came in during the sign out still belongs to the old session, and a
    // later refusal may run the cleanup again.
    markPersonalDataFlushed();
    signOutUnderWay = undefined;
  } else {
    assignLocation(expiredSessionEntrypoint());
  }
};

const leaveOnRefusal: OperationLink<AppRouter> = ({ op, next }) =>
  observable((observer) =>
    next(op).subscribe({
      next: (value) => observer.next(value),
      complete: () => observer.complete(),
      error: (error) => {
        // A guest has no session that could have expired, see `LoginGate`. The cleanup forgets the
        // login, so the other calls of an expired session know it by the sign out under way.
        const isExpired = signOutUnderWay !== undefined || readPreference('has-logged-in');
        if (error.data?.code !== 'UNAUTHORIZED' || !isExpired) {
          observer.error(error);
          return;
        }
        signOutUnderWay ??= leaveExpiredSession();
        void signOutUnderWay.finally(() => observer.error(error));
      },
    }),
  );

/**
 * Signs out a user whose session has expired and sends them to `/entrypoint`, once the server
 * answers a call with `UNAUTHORIZED`. The call fails only after that, so no screen shows an error
 * on the way out. For a guest the same answer is an error like any other.
 *
 * It looks at each call and not at the status of the response: a batch that also holds a call
 * anybody may make is answered with a 207, which says nothing about the expired session.
 */
export const expiredSessionLink: TRPCLink<AppRouter> = () => leaveOnRefusal;
