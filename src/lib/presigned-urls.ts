import { S3_BUCKET_NAME, s3Client, s3ClientPublic } from '@/lib/s3';
import type { UploadPolicy } from '@/lib/upload-policy';
import {
  CreateMultipartUploadCommand,
  GetObjectCommand,
  PutObjectCommand,
  UploadPartCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'node:crypto';

/** Long enough to start a large upload on camp wifi; the URL is used right after it is made. */
const UPLOAD_EXPIRES_IN_SECONDS = 600;

/** A gigabyte over a slow line takes hours; the URLs are void once the upload is finished. */
const MULTIPART_EXPIRES_IN_SECONDS = 6 * 60 * 60;

/**
 * Traefik cuts off a request body after 60 seconds, however far it got. At this size a part gets
 * through on a line of about one megabit per second, while S3 takes no part below 5 MB.
 */
const MULTIPART_PART_BYTES = 8 * 1024 * 1024;

/** A download link sits in a rendered list or chat for a while before somebody opens it. */
const DOWNLOAD_EXPIRES_IN_SECONDS = 3600;

interface PresignedUploadInput<ContentType extends string> {
  /** Where the object goes, ending in a slash. The name below it is chosen here. */
  keyPrefix: string;
  /** the MIME type the browser will send */
  contentType: ContentType;
  /** the byte size the browser will send */
  contentLength: number;
}

/**
 * Signs a PUT into the shared bucket, and is the only place that does: ESLint keeps the
 * presigner out of every other file, so no upload can be signed around these rules.
 *
 * - The type and the size have to be allowed by the policy.
 * - The URL is only valid for exactly that type and size. Both headers are part of the
 *   signature, so the storage answers any other body with SignatureDoesNotMatch. The
 *   presigner leaves `content-type` out of the signature by default, which would let the
 *   uploader store the object as `text/html`, and a URL without a length accepts any size.
 * - The object name is random and chosen here, never by the browser.
 * - The URL expires after ten minutes.
 *
 * Who may upload, and what happens to the object afterwards, stays with the caller.
 *
 * @param policy - what this kind of upload may store
 * @param input - the prefix to store under, and the type and byte size the browser will PUT
 * @returns the signed URL and the key the object will be stored under
 */
export const createPresignedUploadUrl = async <ContentType extends string>(
  policy: UploadPolicy<ContentType>,
  { keyPrefix, contentType, contentLength }: PresignedUploadInput<ContentType>,
): Promise<{ url: string; key: string }> => {
  // the procedure's input schema has refused these already; this holds without one
  if (!Object.hasOwn(policy.extensions, contentType)) {
    throw new Error(`Upload refused, content type ${contentType} is not allowed`);
  }
  if (!Number.isInteger(contentLength) || contentLength <= 0 || contentLength > policy.maxBytes) {
    throw new Error(`Upload refused, ${String(contentLength)} bytes is not an allowed size`);
  }
  if (!keyPrefix.endsWith('/')) {
    throw new Error('Upload refused, the key prefix has to end in a slash');
  }

  const key = `${keyPrefix}${randomUUID()}.${policy.extensions[contentType]}`;
  const url = await getSignedUrl(
    s3ClientPublic,
    new PutObjectCommand({
      Bucket: S3_BUCKET_NAME,
      Key: key,
      ContentType: contentType,
      ContentLength: contentLength,
    }),
    { expiresIn: UPLOAD_EXPIRES_IN_SECONDS, signableHeaders: new Set(['content-type']) },
  );

  return { url, key };
};

export interface PresignedMultipartUpload {
  /** the random folder the object goes into, chosen here */
  folder: string;
  uploadId: string;
  /** how the browser has to cut the file: every part has this size, only the last is shorter */
  partBytes: number;
  /** one URL per part, in order */
  partUrls: string[];
}

/**
 * Starts an upload in parts into the shared bucket, for a file too large for the single PUT of
 * `createPresignedUploadUrl`, and signs the PUT of every part. The same rules hold: the storage
 * takes the content type from here, each URL is only valid for exactly the size of its part, and
 * the object goes into a random folder. Nothing is visible in the bucket until the caller
 * completes the upload; one that is never completed has to be aborted.
 *
 * @param maxBytes - the largest file this kind of upload may store
 * @param input - the object's name inside its folder, and the type and byte size of the file
 * @returns the upload, and the URLs the browser PUTs the parts to
 */
export const startPresignedMultipartUpload = async (
  maxBytes: number,
  {
    filename,
    contentType,
    contentLength,
  }: { filename: string; contentType: string; contentLength: number },
): Promise<PresignedMultipartUpload> => {
  if (!Number.isInteger(contentLength) || contentLength <= 0 || contentLength > maxBytes) {
    throw new Error(`Upload refused, ${String(contentLength)} bytes is not an allowed size`);
  }
  if (filename === '' || filename.includes('/')) {
    throw new Error('Upload refused, the file name has to be a single path segment');
  }

  const folder = randomUUID();
  const target = { Bucket: S3_BUCKET_NAME, Key: `${folder}/${filename}` };
  const { UploadId: uploadId } = await s3Client.send(
    new CreateMultipartUploadCommand({ ...target, ContentType: contentType }),
  );
  if (uploadId === undefined) throw new Error('The storage started an upload without an id');

  const partUrls = await Promise.all(
    Array.from({ length: Math.ceil(contentLength / MULTIPART_PART_BYTES) }, (_, index) =>
      getSignedUrl(
        s3ClientPublic,
        new UploadPartCommand({
          ...target,
          UploadId: uploadId,
          PartNumber: index + 1,
          ContentLength: Math.min(
            MULTIPART_PART_BYTES,
            contentLength - index * MULTIPART_PART_BYTES,
          ),
        }),
        { expiresIn: MULTIPART_EXPIRES_IN_SECONDS },
      ),
    ),
  );
  return { folder, uploadId, partBytes: MULTIPART_PART_BYTES, partUrls };
};

/**
 * Signs a link the browser reads one object of the shared bucket through, valid for an hour.
 * The caller has checked that the key is one this user may read.
 *
 * @param key - the object to read
 * @returns the signed URL
 */
export const createPresignedDownloadUrl = async (key: string): Promise<string> =>
  getSignedUrl(s3ClientPublic, new GetObjectCommand({ Bucket: S3_BUCKET_NAME, Key: key }), {
    expiresIn: DOWNLOAD_EXPIRES_IN_SECONDS,
  });
