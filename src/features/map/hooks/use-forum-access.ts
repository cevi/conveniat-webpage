import { useAuthStatus } from '@/hooks/use-auth-status';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { useTRPC } from '@/trpc/client';
import type { Locale } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { useQuery } from '@tanstack/react-query';

/**
 * Whether the user can report something in the forum: `member` can, a `guest` has to log in
 * first, and `off` means the forum is switched off, where every report goes.
 */
export type ForumAccess = 'loading' | 'guest' | 'member' | 'off';

export const useForumAccess = (): ForumAccess => {
  const trpc = useTRPC();
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const sessionStatus = useAuthStatus();
  const isSignedIn = sessionStatus === 'authenticated';
  const { data: dashboard } = useQuery(
    trpc.appContent.getDashboardConfig.queryOptions({ locale }, { enabled: isSignedIn }),
  );
  if (sessionStatus === 'loading') return 'loading';
  if (!isSignedIn) return 'guest';
  return dashboard?.featureFlags.forumEnabled === false ? 'off' : 'member';
};
