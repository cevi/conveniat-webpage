'use client';
import { useAuthStatus } from '@/hooks/use-auth-status';
import { useTRPC } from '@/trpc/client';

import { useQuery } from '@tanstack/react-query';

/** What the signed-in user does with the emergency alerts, see `EMERGENCY_READER_ROLES`. */
export type AlertConsoleAccess = 'read' | 'handle' | 'none';

/**
 * Whether the user reads the emergency alerts in the Einsatzzentrale, handles them there, or
 * neither; undefined while that is unknown, and for a guest. Asks only once signed in: a guest's request
 * would be answered with a 401, which signs the app out. The answer stays in the persisted
 * cache, so the way in shows offline too; a cache restored from an older app may hold another
 * shape, so it is read defensively.
 */
export const useAlertAccess = (): AlertConsoleAccess | undefined => {
  const trpc = useTRPC();
  const signedIn = useAuthStatus() === 'authenticated';
  const answer: unknown = useQuery(
    trpc.admin.getAlertAccess.queryOptions(undefined, { enabled: signedIn }),
  ).data;
  if (!signedIn || typeof answer !== 'object' || answer === null) return undefined;

  const { access } = answer as Record<string, unknown>;
  if (access === 'read' || access === 'handle') return access;
  // a cache restored from an older app may hold another shape, which grants nothing
  return 'none';
};
