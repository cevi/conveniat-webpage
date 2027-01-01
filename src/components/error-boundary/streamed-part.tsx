'use client';

import { isConnectionLostError } from '@/utils/connection-lost-error';
import { isDraftOrPreviewMode } from '@/utils/draft-mode';
import { reportPageError } from '@/utils/report-page-error';
import React from 'react';
import { ErrorBoundary } from 'react-error-boundary';

/**
 * Reports a part that fails in the browser, which nothing else would notice: the page around it
 * keeps working. A lost connection is no fault, and an error with a digest comes from the server,
 * which logged it.
 */
const reportFailedPart = (error: unknown, info: React.ErrorInfo): void => {
  console.error('Caught error in a part of the layout:', error, info);
  const isServerError = error instanceof Error && 'digest' in error;
  if (isServerError || isConnectionLostError(error)) return;
  if (!navigator.onLine || isDraftOrPreviewMode()) return;
  reportPageError(error, { context: 'streamed-part-error-boundary' });
};

/**
 * A part of the layout that streams in after the prerendered shell, mostly because it reads the
 * session. When the connection drops before its rows arrive, which on camp wifi is common, React
 * fails it with "Connection closed" (#412). Without a boundary of its own that error reaches
 * `(frontend)/error.tsx`, which replaces the whole layout, header and page included. Here the
 * part keeps showing what the shell showed in its place.
 *
 * Without the database that fallback can fail as well, the published menu for one. The page then
 * goes without the part. New children arrive with the next load of the page's data, and with them
 * the part gets another chance: a retry of the page brings the menu and the tab bar back too.
 */
export const StreamedPart: React.FC<{ fallback: React.ReactNode; children: React.ReactNode }> = ({
  fallback,
  children,
}) => (
  <ErrorBoundary fallback={<></>} resetKeys={[children]} onError={reportFailedPart}>
    <ErrorBoundary fallback={fallback} resetKeys={[children]} onError={reportFailedPart}>
      <React.Suspense fallback={fallback}>{children}</React.Suspense>
    </ErrorBoundary>
  </ErrorBoundary>
);
