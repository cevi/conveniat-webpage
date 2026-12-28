import { ANSWERED_BY_SERVICE_WORKER_HEADER } from '@/utils/service-worker-messages';

/** A request that hangs for this long counts as no answer. */
const SESSION_REQUEST_TIMEOUT_MS = 10_000;

/**
 * Asks the server who is logged in, `null` for nobody. `undefined` while it cannot tell: no
 * answer, an error, or an answer the service worker made up from its cache. next-auth reports
 * all of these as "logged out", so nobody may be logged out on its word alone.
 */
export const fetchSessionUser = async (): Promise<unknown> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), SESSION_REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch('/api/auth/session', {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok || response.headers.has(ANSWERED_BY_SERVICE_WORKER_HEADER)) return undefined;
    const session = (await response.json()) as { user?: unknown } | null;
    return session?.user ?? null;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timeoutId);
  }
};

/** Asks the server whether the session is still valid, `undefined` while it cannot tell. */
export const fetchSessionVerdict = async (): Promise<'valid' | 'expired' | undefined> => {
  const user = await fetchSessionUser();
  if (user === undefined) return undefined;
  return user === null ? 'expired' : 'valid';
};
