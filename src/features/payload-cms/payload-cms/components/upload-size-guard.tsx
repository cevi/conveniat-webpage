'use client';

import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import {
  fileTooLargeMessageFor,
  MAX_UPLOAD_FILE_BYTES,
  maxDocumentBytesFor,
} from '@/features/payload-cms/payload-cms/utils/upload-size-limit';
import { toast, useConfig, useTranslation } from '@payloadcms/ui';
import type React from 'react';
import { useEffect } from 'react';

const filesOf = (event: Event): FileList | undefined => {
  if (event.type === 'drop') return (event as DragEvent).dataTransfer?.files;
  if (event.type === 'paste') return (event as ClipboardEvent).clipboardData?.files;
  if (event.target instanceof HTMLInputElement && event.target.type === 'file') {
    return event.target.files ?? undefined;
  }
  return undefined;
};

/**
 * The collection whose edit view, on the page or in a drawer, the file was given to. The bulk upload
 * sits in no edit view, so there the address of the page decides.
 */
const collectionSlugAt = (target: EventTarget | null): string | undefined => {
  const editView =
    target instanceof Element ? target.closest('[class*="collection-edit--"]') : undefined;
  return (
    /(?:^|\s)collection-edit--(\S+)/.exec(editView?.className ?? '')?.[1] ??
    /\/collections\/([^/]+)/.exec(globalThis.location.pathname)?.[1]
  );
};

/**
 * Refuses a file above the upload limit as soon as an editor picks, drops or pastes it, instead of
 * after the browser has sent much of it. Payload's upload fields have no hook for
 * this, so the listeners sit on the document in the capture phase, which runs before both React's
 * handlers on the root and Payload's dropzone listeners. The server refuses such a file as well.
 */
const useRefuseOversizedUploads = (): void => {
  const { i18n } = useTranslation();
  const { config } = useConfig();
  const locale = getAdminLocale(i18n);

  useEffect(() => {
    const refuseOversized = (event: Event): void => {
      const files = filesOf(event);
      if (files === undefined) return;

      // Only documents skip the server. A page that is no upload itself can have a field for them.
      const slug = collectionSlugAt(event.target);
      const passesServer =
        slug !== 'documents' &&
        config.collections.some((collection) => collection.slug === slug && collection.upload);
      const maxBytesFor = (file: File): number =>
        passesServer ? MAX_UPLOAD_FILE_BYTES : maxDocumentBytesFor(file);

      const oversized = [...files].filter((file) => file.size > maxBytesFor(file));
      if (oversized.length === 0) return;

      event.preventDefault();
      event.stopPropagation();
      if (event.target instanceof HTMLInputElement) event.target.value = '';
      for (const file of oversized) {
        toast.error(fileTooLargeMessageFor(file, maxBytesFor(file), locale));
      }
    };

    const events = ['change', 'drop', 'paste'] as const;
    for (const type of events) document.addEventListener(type, refuseOversized, true);
    return (): void => {
      for (const type of events) document.removeEventListener(type, refuseOversized, true);
    };
  }, [config, locale]);
};

/**
 * Wraps the admin panel so every upload field refuses files above the limit before sending them.
 *
 * @param props - the admin panel
 * @returns the children, unchanged
 */
export const UploadSizeGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  useRefuseOversizedUploads();
  return children;
};
