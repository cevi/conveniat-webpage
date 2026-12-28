'use client';

import type { UnavailableQuery } from '@/components/ui/query-unavailable';
import { QueryUnavailable } from '@/components/ui/query-unavailable';
import { labels } from '@/features/material/components/material-labels';
import {
  EmptyState,
  LoadingState,
  MaterialButton,
} from '@/features/material/components/material-ui';
import { useMaterialLocale } from '@/features/material/hooks/use-material';
import {
  getMaterialErrorKind,
  type MaterialQueryErrorLike,
} from '@/features/material/utils/query-errors';
import type { StaticTranslationString } from '@/types/types';
import { queryAvailability } from '@/utils/query-availability';
import { LogIn } from 'lucide-react';
import { signIn } from 'next-auth/react';
import type React from 'react';
import { useCallback } from 'react';

const messages: Record<'forbidden' | 'notFound', StaticTranslationString> = {
  forbidden: labels.teamOnly,
  notFound: labels.notFound,
};

/** Signs in through Cevi.DB and comes back to the page the reader was on. */
const useSignIn = (): (() => void) =>
  useCallback((): void => {
    void signIn('cevi-db', { callbackUrl: globalThis.location.href });
  }, []);

/**
 * What stands in for the data of a material query that has none: that it loads, or why it did
 * not come, being offline, a failure to try again, signed out, the material team's page or
 * something that does not exist. Never the raw error code.
 */
export const MaterialQueryPlaceholder: React.FC<{
  query: UnavailableQuery & { error: Pick<MaterialQueryErrorLike, 'data'> | null };
}> = ({ query }) => {
  const locale = useMaterialLocale();
  const login = useSignIn();
  const kind = getMaterialErrorKind(query.error);

  if (kind === 'signedOut') {
    return (
      <div className="flex flex-col items-center gap-3 px-4 py-8 text-center text-sm text-green-700">
        {labels.notSignedIn[locale]}
        <MaterialButton onClick={login}>
          <LogIn aria-hidden />
          {labels.signIn[locale]}
        </MaterialButton>
      </div>
    );
  }
  if (kind !== 'other') return <EmptyState text={messages[kind][locale]} />;
  if (queryAvailability(query) === 'loading') return <LoadingState text={labels.loading[locale]} />;
  return <QueryUnavailable query={query} errorTitle={labels.loadFailed[locale]} locale={locale} />;
};
