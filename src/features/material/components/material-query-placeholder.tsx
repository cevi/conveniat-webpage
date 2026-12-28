'use client';

import { LoginButtonContent } from '@/components/ui/buttons/login-button-content';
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
import { useLogin } from '@/hooks/use-login';
import type { StaticTranslationString } from '@/types/types';
import { queryAvailability } from '@/utils/query-availability';
import { LogIn } from 'lucide-react';
import type React from 'react';

const messages: Record<'forbidden' | 'notFound', StaticTranslationString> = {
  forbidden: labels.teamOnly,
  notFound: labels.notFound,
};

/**
 * What stands in for the data of a material query that has none: that it loads, or why it did
 * not come, being offline, a failure to try again, signed out, the material team's page or
 * something that does not exist. Never the raw error code.
 */
export const MaterialQueryPlaceholder: React.FC<{
  query: UnavailableQuery & { error: Pick<MaterialQueryErrorLike, 'data'> | null };
}> = ({ query }) => {
  const locale = useMaterialLocale();
  const { login, isConnecting } = useLogin();
  const kind = getMaterialErrorKind(query.error);

  if (kind === 'signedOut') {
    return (
      <div className="flex flex-col items-center gap-3 px-4 py-8 text-center text-sm text-green-700">
        {labels.notSignedIn[locale]}
        <MaterialButton disabled={isConnecting} onClick={() => login()}>
          <LoginButtonContent isConnecting={isConnecting} locale={locale} icon={LogIn}>
            {labels.signIn[locale]}
          </LoginButtonContent>
        </MaterialButton>
      </div>
    );
  }
  if (kind !== 'other') return <EmptyState text={messages[kind][locale]} />;
  if (queryAvailability(query) === 'loading') return <LoadingState text={labels.loading[locale]} />;
  return <QueryUnavailable query={query} errorTitle={labels.loadFailed[locale]} locale={locale} />;
};
