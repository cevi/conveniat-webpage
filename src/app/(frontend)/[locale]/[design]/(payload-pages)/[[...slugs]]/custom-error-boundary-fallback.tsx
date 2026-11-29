'use client';

import { PermissionError } from '@/app/(frontend)/[locale]/[design]/(payload-pages)/[[...slugs]]/permission-error';
import { PreviewError } from '@/app/(frontend)/[locale]/[design]/(payload-pages)/[[...slugs]]/preview-error';
import { ConnectionLost } from '@/components/error-boundary/connection-lost';
import { isConnectionLostError } from '@/utils/connection-lost-error';
import { useSearchParams } from 'next/navigation';
import type React from 'react';
import { useContext } from 'react';
import { ErrorBoundaryContext } from 'react-error-boundary';

/**
 * What the boundary around a page shows instead of it.
 *
 * `children` is the 404 page, and it is streamed like the page. When the connection dropped, it
 * may be missing as well: it would throw again, past this boundary, and the global error page
 * would replace the whole layout. A dropped connection is no missing page anyway.
 */
export const CustomErrorBoundaryFallback: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  const searchParameters = useSearchParams();
  const caughtError: unknown = useContext(ErrorBoundaryContext)?.error;
  const error = searchParameters.get('error') ?? '';

  if (error === 'permission') {
    return <PermissionError />;
  }

  const requestedAsPreview = searchParameters.get('preview') === 'true';
  if (requestedAsPreview) {
    return <PreviewError />;
  }

  if (isConnectionLostError(caughtError)) {
    return <ConnectionLost />;
  }
  return <>{children}</>;
};
