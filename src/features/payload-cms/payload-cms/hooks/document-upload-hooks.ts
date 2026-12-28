import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import { MAX_UPLOAD_FILE_BYTES } from '@/features/payload-cms/payload-cms/utils/upload-size-limit';
import { S3_BUCKET_NAME, s3Client } from '@/lib/s3';
import type { StaticTranslationString } from '@/types/types';
import { DeleteObjectCommand } from '@aws-sdk/client-s3';
import type {
  CollectionAfterErrorHook,
  CollectionBeforeChangeHook,
  CollectionBeforeOperationHook,
  PayloadRequest,
} from 'payload';
import { APIError } from 'payload';

const missingUploadMessage: StaticTranslationString = {
  de: 'Das Dokument wurde nicht gespeichert, weil die Datei nicht hochgeladen ist.',
  en: 'The document was not saved because its file has not been uploaded.',
  fr: 'Le document n’a pas été enregistré, car son fichier n’a pas été téléversé.',
};

const takenFilenameMessage: StaticTranslationString = {
  de: 'In der Zwischenzeit wurde eine Datei mit dem gleichen Namen hochgeladen. Speichere noch einmal.',
  en: 'A file with the same name has been uploaded in the meantime. Save again.',
  fr: 'Un fichier du même nom a été téléversé entre-temps. Enregistre encore une fois.',
};

const tooLargeToDuplicateMessage: StaticTranslationString = {
  de: 'Dieses Dokument ist zu gross zum Duplizieren. Erstelle ein neues und lade die Datei dort hoch.',
  en: 'This document is too large to duplicate. Create a new one and upload the file there.',
  fr: 'Ce document est trop volumineux pour être dupliqué. Crées-en un nouveau et téléverse le fichier.',
};

/** Payload's own answers when the browser hands in no valid receipt for a file. */
const MISSING_RECEIPT_ERRORS = new Set([
  'A verified client upload reference is required.',
  'Invalid or expired client upload reference.',
]);

/** The random folder of a file the browser put into the bucket itself, if this request has one. */
const directUploadFolderOf = ({ file }: PayloadRequest): string | undefined => {
  const context = file?.clientUploadContext;
  if (typeof context !== 'object' || context === null || !('_objectKey' in context)) {
    return undefined;
  }
  return typeof context._objectKey === 'string' ? context._objectKey : undefined;
};

/**
 * Duplicating a document has Payload load its whole file into memory, so that ends at the size
 * that may pass through Node.
 */
export const refuseDuplicatingLargeFile: CollectionBeforeOperationHook = async ({
  args,
  operation,
  req,
}) => {
  if (operation !== 'create') return;
  const { duplicateFromID } = args as { duplicateFromID?: string | number | null };
  if (duplicateFromID === undefined || duplicateFromID === null) return;
  const source = await req.payload.findByID({
    collection: 'documents',
    id: String(duplicateFromID),
    depth: 0,
    disableErrors: true,
    select: { filesize: true },
  });
  if ((source?.filesize ?? 0) > MAX_UPLOAD_FILE_BYTES) {
    throw new APIError(tooLargeToDuplicateMessage[getAdminLocale(req.i18n)], 400);
  }
};

/** A browser names no type for a file it does not know. A form upload falls back to this one. */
export const prepareDirectUpload: CollectionBeforeOperationHook = ({ req }) => {
  if (directUploadFolderOf(req) !== undefined && req.file?.mimetype === '') {
    req.file.mimetype = 'application/octet-stream';
  }
};

/**
 * Payload looks for a free file name again when it saves. If somebody took ours while the file
 * was on its way, the document would get another name than its file in the bucket has.
 */
export const refuseTakenFilename: CollectionBeforeChangeHook = ({ data, req }) => {
  if (
    directUploadFolderOf(req) !== undefined &&
    (data as { filename?: string }).filename !== req.file?.name
  ) {
    throw new APIError(takenFilenameMessage[getAdminLocale(req.i18n)], 409);
  }
  return data as unknown;
};

/** Deletes the file of a document that could not be saved: saving again uploads it again. */
export const cleanUpRefusedUpload: CollectionAfterErrorHook = async ({ req }) => {
  const folder = directUploadFolderOf(req);
  if (folder === undefined || req.file === undefined) return;
  try {
    // an error after the write, like one of a later hook, leaves the document and its file
    const { totalDocs } = await req.payload.count({
      collection: 'documents',
      where: { _objectKey: { equals: folder } },
    });
    if (totalDocs > 0) return;
    await s3Client.send(
      new DeleteObjectCommand({ Bucket: S3_BUCKET_NAME, Key: `${folder}/${req.file.name}` }),
    );
  } catch (error) {
    req.payload.logger.warn({
      err: error,
      'document_upload.folder': folder,
      msg: 'Could not delete the file of a refused document',
    });
  }
};

/**
 * `DocumentUploads` sends the form without a receipt when an upload was cancelled or failed, and
 * Payload refuses that in English.
 */
export const explainMissingUpload: CollectionAfterErrorHook = ({ error, req }) => {
  if (!MISSING_RECEIPT_ERRORS.has(error.message)) return;
  return {
    response: { errors: [{ message: missingUploadMessage[getAdminLocale(req.i18n)] }] },
    status: 400,
  };
};
