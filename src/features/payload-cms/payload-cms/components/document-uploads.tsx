'use client';

import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import {
  uploadDocument,
  UploadRefusedError,
} from '@/features/payload-cms/payload-cms/utils/upload-document';
import type { Locale, StaticTranslationString } from '@/types/types';
import { Button, toast, useTranslation, useUploadHandlers } from '@payloadcms/ui';
import type React from 'react';
import { useEffect } from 'react';

/** Below this the upload is over before anybody could read how far it is. */
const SHOW_PROGRESS_FROM_BYTES = 16 * 1024 * 1024;

const progressText = (name: string, share: number, locale: Locale): string => {
  // the last percent is for putting the parts together
  const percent = `${String(Math.min(99, Math.floor(share * 100)))}\u00A0%`;
  switch (locale) {
    case 'en': {
      return `Uploading “${name}”: ${percent}. Keep this page open.`;
    }
    case 'fr': {
      return `Téléversement de «\u00A0${name}\u00A0»\u00A0: ${percent}. Laisse cette page ouverte.`;
    }
    default: {
      return `«${name}» wird hochgeladen: ${percent}. Lass diese Seite offen.`;
    }
  }
};

const cancelText: StaticTranslationString = { de: 'Abbrechen', en: 'Cancel', fr: 'Annuler' };

const failedText = (name: string, locale: Locale): string => {
  switch (locale) {
    case 'en': {
      return `“${name}” could not be uploaded. Check your internet connection and save again.`;
    }
    case 'fr': {
      return `«\u00A0${name}\u00A0» n’a pas pu être téléversé. Vérifie ta connexion internet et enregistre encore une fois.`;
    }
    default: {
      return `«${name}» konnte nicht hochgeladen werden. Prüfe deine Internetverbindung und speichere noch einmal.`;
    }
  }
};

/** Uploads the file of a document and shows how far it is. */
const uploadWithProgress = async (
  file: File,
  locale: Locale,
): Promise<{ signedReceipt: string; filename: string } | undefined> => {
  const cancel = new AbortController();
  const toastId = `document-upload-${crypto.randomUUID()}`;
  const showProgress = (share: number): void => {
    if (file.size < SHOW_PROGRESS_FROM_BYTES || cancel.signal.aborted) return;
    toast.loading(progressText(file.name, share, locale), {
      id: toastId,
      duration: Infinity,
      closeButton: false,
      action: (
        <Button
          buttonStyle="secondary"
          size="small"
          margin={false}
          extraButtonProps={{ style: { flexShrink: 0 } }}
          onClick={() => cancel.abort()}
        >
          {cancelText[locale]}
        </Button>
      ),
    });
  };

  // a listener of its own, so that one finished upload does not end the warning of the others
  const over = new AbortController();
  window.addEventListener('beforeunload', (event) => event.preventDefault(), {
    signal: over.signal,
  });
  showProgress(0);
  try {
    return await uploadDocument(file, { onProgress: showProgress, signal: cancel.signal });
  } catch (error) {
    if (!cancel.signal.aborted) {
      const reason = error instanceof UploadRefusedError ? error.message : '';
      toast.error(reason === '' ? failedText(file.name, locale) : reason);
    }
    return undefined;
  } finally {
    over.abort();
    toast.dismiss(toastId);
  }
};

const useDirectDocumentUploads = (): void => {
  const { setUploadHandler } = useUploadHandlers();
  const { i18n } = useTranslation();
  const locale = getAdminLocale(i18n);

  useEffect(() => {
    setUploadHandler({
      collectionSlug: 'documents',
      handler: async ({ file, updateFilename }) => {
        const upload = await uploadWithProgress(file, locale);
        // Payload's bulk upload counts a handler that throws as a saved document. Without a
        // receipt the server refuses the document instead, see `explainMissingUpload`.
        if (upload === undefined) return { signedReceipt: '' };
        updateFilename(upload.filename);
        return { signedReceipt: upload.signedReceipt };
      },
    });
  }, [locale, setUploadHandler]);
};

/**
 * Wraps the admin panel so the file of a document goes straight into the bucket, whether from its
 * own page, a drawer or the bulk upload. The server only sees the receipt, so its size does not
 * matter to the memory of a replica.
 *
 * @param props - the admin panel
 * @returns the children, unchanged
 */
export const DocumentUploads: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  useDirectDocumentUploads();
  return children;
};
