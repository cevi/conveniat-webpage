'use client';

import type { OnboardingContext } from '@/features/onboarding/state/onboarding-finite-state-machine';
import { useAuthStatus } from '@/hooks/use-auth-status';
import { reloadLocation } from '@/utils/assign-location';
import { fetchSessionVerdict } from '@/utils/session-verdict';
import { useSession } from 'next-auth/react';
import { useCallback, useEffect, useRef, useState } from 'react';

/** How long next-auth may take for the session before the onboarding stops waiting for it. */
const SESSION_TIMEOUT_MS = 3000;
/** How often the server is asked again while it does not answer. */
const RETRY_INTERVAL_MS = 5000;

/**
 * Who is using the onboarding, with `unknown` for a server that does not answer. next-auth
 * reports a failed session request as `unauthenticated`, which would show the login to a
 * logged-in user, so that answer is checked with the server first. While it stays unknown the
 * server is asked again on its own.
 */
export const useOnboardingAuthStatus = (
  isOnline: boolean,
): { authStatus: OnboardingContext['authStatus']; isAsking: boolean; askAgain: () => void } => {
  const status = useAuthStatus();
  const { update } = useSession();
  const [verdict, setVerdict] = useState<'unauthenticated' | 'unknown' | undefined>();
  const [isAsking, setIsAsking] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // `update` gets a new identity with every change of the session
  const updateReference = useRef(update);
  useEffect(() => {
    updateReference.current = update;
  }, [update]);

  useEffect(() => {
    if (status === 'authenticated') return;

    let isCancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const ask = async (): Promise<void> => {
      setIsAsking(true);
      const answer = await fetchSessionVerdict();
      if (isCancelled) return;
      setIsAsking(false);

      if (answer === 'valid') {
        // next-auth takes no new session while its own request is still hanging
        if (status === 'loading') reloadLocation();
        else await updateReference.current();
        return;
      }
      setVerdict(answer === 'expired' ? 'unauthenticated' : 'unknown');
      if (answer === undefined) timer = setTimeout(() => void ask(), RETRY_INTERVAL_MS);
    };

    if (status === 'loading') {
      timer = setTimeout(() => {
        setVerdict((previous) => previous ?? 'unknown');
        if (isOnline) void ask();
      }, SESSION_TIMEOUT_MS);
    } else if (isOnline) {
      void ask();
    }

    return (): void => {
      isCancelled = true;
      clearTimeout(timer);
    };
  }, [status, isOnline, attempt]);

  const askAgain = useCallback((): void => setAttempt((previous) => previous + 1), []);

  let authStatus: OnboardingContext['authStatus'] = verdict ?? 'loading';
  if (status === 'authenticated') authStatus = 'authenticated';
  else if (verdict === undefined && status === 'unauthenticated' && !isOnline) {
    authStatus = 'unknown';
  }

  return { authStatus, isAsking, askAgain };
};
