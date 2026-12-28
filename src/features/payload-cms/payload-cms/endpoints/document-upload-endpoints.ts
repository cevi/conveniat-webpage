import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import {
  fileTooLargeMessageFor,
  maxDocumentBytesFor,
} from '@/features/payload-cms/payload-cms/utils/upload-size-limit';
import { startPresignedMultipartUpload } from '@/lib/presigned-urls';
import { S3_BUCKET_NAME, s3Client } from '@/lib/s3';
import type { ListMultipartUploadsCommandOutput, MultipartUpload } from '@aws-sdk/client-s3';
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  HeadObjectCommand,
  ListMultipartUploadsCommand,
  ListPartsCommand,
} from '@aws-sdk/client-s3';
import type { PayloadHandler, PayloadRequest } from 'payload';
import {
  assertClientUploadAccess,
  assertClientUploadAllowed,
  createClientUploadReceipt,
  getSafeFileName,
  verifyClientUploadReceipt,
} from 'payload/internal';
import { getSanitizedUploadFilename } from 'payload/shared';
import { z } from 'zod';

const COLLECTION = 'documents';

/** No upload lasts this long: the URLs of its parts expire after six hours. */
const ABANDONED_AFTER_MS = 24 * 60 * 60 * 1000;

/** What the browser needs to send the file, and the receipt it hands in with the document. */
export interface StartedDocumentUpload {
  signedReceipt: string;
  /** the name the file is stored under, free in the collection */
  filename: string;
  partBytes: number;
  partUrls: string[];
}

const startSchema = z.object({
  filename: z.string().min(1).max(1000),
  mimeType: z.string().max(255),
  size: z.number().int().positive(),
});

const receiptSchema = z.object({ signedReceipt: z.string() });

/** `_objectKey` and `prefix` are what Payload stores on the document, the rest is ours. */
const contextSchema = z.object({
  _objectKey: z.string(),
  uploadId: z.string(),
  size: z.number(),
});

const badRequest = (): Response => Response.json({}, { status: 400 });

/** The upload a request is about. Payload checks that the receipt is this user's and still valid. */
const readUpload = async (
  request: PayloadRequest,
): Promise<
  { target: { Bucket: string; Key: string }; uploadId: string; size: number } | undefined
> => {
  const body = receiptSchema.safeParse(await request.json?.().catch(() => {}));
  if (!body.success) return undefined;
  const receipt = verifyClientUploadReceipt({
    collectionSlug: COLLECTION,
    req: request,
    signedReceipt: body.data.signedReceipt,
  });
  const { _objectKey: folder, uploadId, size } = contextSchema.parse(receipt.context);
  return {
    target: { Bucket: S3_BUCKET_NAME, Key: `${folder}/${receipt.filename}` },
    uploadId,
    size,
  };
};

/**
 * Drops the parts of uploads nobody finished, like those of a closed tab. They take up space, but
 * no listing of the bucket shows them. Running with every new upload saves a scheduled task.
 */
const abortAbandonedUploads = async (): Promise<void> => {
  const uploads: MultipartUpload[] = [];
  let page: ListMultipartUploadsCommandOutput | undefined;
  do {
    page = await s3Client.send(
      new ListMultipartUploadsCommand({
        Bucket: S3_BUCKET_NAME,
        KeyMarker: page?.NextKeyMarker,
        UploadIdMarker: page?.NextUploadIdMarker,
      }),
    );
    uploads.push(...(page.Uploads ?? []));
  } while (page.IsTruncated === true && page.NextKeyMarker !== undefined);

  const abandoned = uploads.filter(
    ({ Initiated: startedAt }) =>
      startedAt !== undefined && Date.now() - startedAt.getTime() > ABANDONED_AFTER_MS,
  );
  for (const { Key, UploadId } of abandoned) {
    await s3Client.send(new AbortMultipartUploadCommand({ Bucket: S3_BUCKET_NAME, Key, UploadId }));
  }
};

/**
 * Starts the upload of a document from the browser straight into the bucket, so that no replica
 * has to hold the file. The answer carries Payload's own receipt for client uploads, which the
 * document is saved with once the file is there.
 */
export const startDocumentUploadHandler: PayloadHandler = async (request) => {
  await assertClientUploadAccess({ collectionSlug: COLLECTION, req: request });
  const { payload } = request;

  const body = startSchema.safeParse(await request.json?.().catch(() => {}));
  if (!body.success) return badRequest();
  const { filename: originalName, mimeType, size } = body.data;
  // a browser that does not know the type sends none, and a form upload falls back to this too
  const contentType = mimeType === '' ? 'application/octet-stream' : mimeType;
  assertClientUploadAllowed({
    collection: payload.collections[COLLECTION].config,
    filename: originalName,
    mimeType: contentType,
  });

  const maxBytes = maxDocumentBytesFor({ type: contentType });
  if (size > maxBytes) {
    const message = fileTooLargeMessageFor(
      { name: originalName, size },
      maxBytes,
      getAdminLocale(request.i18n),
    );
    return Response.json({ errors: [{ message }] }, { status: 413 });
  }

  const filename = await getSafeFileName({
    collectionSlug: COLLECTION,
    desiredFilename: getSanitizedUploadFilename(originalName),
    req: request,
  });
  const { folder, uploadId, partBytes, partUrls } = await startPresignedMultipartUpload(maxBytes, {
    filename,
    contentType,
    contentLength: size,
  });

  // not awaited, the editor should not wait for the cleanup
  abortAbandonedUploads().catch((error: unknown) => {
    payload.logger.warn({ err: error, msg: 'Could not drop abandoned document uploads' });
  });

  return Response.json({
    signedReceipt: createClientUploadReceipt({
      collectionSlug: COLLECTION,
      context: { _objectKey: folder, prefix: '', uploadId, size },
      filename,
      req: request,
    }),
    filename,
    partBytes,
    partUrls,
  } satisfies StartedDocumentUpload);
};

/**
 * Puts the parts of an upload together to the file. The storage names the parts it has, so the
 * browser cannot leave one out. Asked again because the answer got lost, it answers the same.
 */
export const finishDocumentUploadHandler: PayloadHandler = async (request) => {
  const upload = await readUpload(request);
  if (upload === undefined) return badRequest();
  const { target, uploadId, size } = upload;

  try {
    const { Parts: parts = [] } = await s3Client.send(
      new ListPartsCommand({ ...target, UploadId: uploadId }),
    );
    let storedBytes = 0;
    for (const part of parts) storedBytes += part.Size ?? 0;
    if (storedBytes !== size) return Response.json({}, { status: 409 });

    await s3Client.send(
      new CompleteMultipartUploadCommand({
        ...target,
        UploadId: uploadId,
        MultipartUpload: { Parts: parts.map(({ ETag, PartNumber }) => ({ ETag, PartNumber })) },
      }),
    );
  } catch (error) {
    const stored = await s3Client.send(new HeadObjectCommand(target)).catch(() => {});
    if (stored?.ContentLength !== size) throw error;
  }
  return Response.json({});
};

/** Drops the parts of an upload the editor cancelled or that failed for good. */
export const abortDocumentUploadHandler: PayloadHandler = async (request) => {
  const upload = await readUpload(request);
  if (upload === undefined) return badRequest();
  await s3Client.send(
    new AbortMultipartUploadCommand({ ...upload.target, UploadId: upload.uploadId }),
  );
  return Response.json({});
};
