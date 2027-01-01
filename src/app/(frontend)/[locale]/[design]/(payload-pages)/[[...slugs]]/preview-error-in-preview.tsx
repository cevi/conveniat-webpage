'use client';

import { PreviewError } from '@/app/(frontend)/[locale]/[design]/(payload-pages)/[[...slugs]]/preview-error';
import { useSearchParams } from 'next/navigation';
import type React from 'react';

/**
 * Shows why a preview is not available, and its children outside of a preview. `not-found.tsx`
 * gets no search params, so the browser tells the two apart.
 */
export const PreviewErrorInPreview: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isPreview = useSearchParams().get('preview') === 'true';
  return isPreview ? <PreviewError /> : <>{children}</>;
};
