'use client';

import { labels } from '@/features/material/components/material-labels';
import { MaterialQueryPlaceholder } from '@/features/material/components/material-query-placeholder';
import { LoadingState } from '@/features/material/components/material-ui';
import { useMaterialLocale } from '@/features/material/hooks/use-material';
import { type MaterialRole, useRoleRoute } from '@/features/material/hooks/use-material-role';
import { useIsHydrated } from '@/hooks/use-is-hydrated';
import type React from 'react';

/**
 * Renders a screen only for its role and sends the other role to `elsewhere`. Without an answer
 * about the role, for example offline and nothing cached, it says why instead of loading forever.
 */
export const RoleGate: React.FC<{
  role: MaterialRole;
  elsewhere: string;
  children: React.ReactNode;
}> = ({ role, elsewhere, children }) => {
  const locale = useMaterialLocale();
  const { allowed, me } = useRoleRoute(role, elsewhere);
  // the server never knows the role; a cached answer may be there before its HTML is hydrated, and
  // the lists' Activity must not hydrate from the loading state
  const isHydrated = useIsHydrated();
  if (!isHydrated) return <LoadingState text={labels.loading[locale]} />;
  if (me.data === undefined) return <MaterialQueryPlaceholder query={me} />;
  if (!allowed) return <LoadingState text={labels.loading[locale]} />;
  return children;
};
