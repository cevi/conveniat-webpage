import { findConceptPicture } from '@/features/concepts/api/concept-pictures';
import { readPictureFormat } from '@/features/concepts/api/convert-picture';
import type { ConceptProblem } from '@/features/concepts/markdown/problems';
import { conceptProblems } from '@/features/concepts/markdown/problems';
import { createPresignedUploadUrl } from '@/lib/presigned-urls';
import { S3_BUCKET_NAME, s3Client } from '@/lib/s3';
import type { UploadPolicy } from '@/lib/upload-policy';
import { createLogger } from '@/utils/server-logger';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  NoSuchKey,
} from '@aws-sdk/client-s3';
import type { BasePayload, TypedUser } from 'payload';
import { ValidationError } from 'payload';

const logger = createLogger('concepts');

export const CONCEPT_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const;
export type ConceptImageType = (typeof CONCEPT_IMAGE_TYPES)[number];

export const conceptImagePolicy: UploadPolicy<ConceptImageType> = {
  extensions: { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' },
  maxBytes: 15 * 1024 * 1024,
};

const TYPE_OF_FORMAT: Record<string, ConceptImageType | undefined> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
};

/** Where an upload waits until a text shows it. The storage clears `temp/` after a day. */
const uploadPrefix = (pageId: string, key: string): string => `temp/concepts/${pageId}/${key}/`;

/** The one-time address a picture is uploaded to, for one name on one page. */
export const createConceptUpload = async (
  pageId: string,
  key: string,
  contentType: ConceptImageType,
  contentLength: number,
): Promise<string> => {
  const { url } = await createPresignedUploadUrl(conceptImagePolicy, {
    keyPrefix: uploadPrefix(pageId, key),
    contentType,
    contentLength,
  });
  return url;
};

/** Takes the newest upload for a name into the pictures of the page, or says what is wrong with it. */
const takeConceptUpload = async (
  payload: BasePayload,
  user: TypedUser,
  pageId: string,
  key: string,
): Promise<ConceptProblem | undefined> => {
  const { Contents: found = [] } = await s3Client.send(
    new ListObjectsV2Command({ Bucket: S3_BUCKET_NAME, Prefix: uploadPrefix(pageId, key) }),
  );
  const newest = found.toSorted(
    (one, other) => (other.LastModified?.getTime() ?? 0) - (one.LastModified?.getTime() ?? 0),
  )[0];
  if (newest?.Key === undefined) return undefined;

  let picture: { data: Buffer; mimetype: ConceptImageType } | undefined;
  if ((newest.Size ?? 0) <= conceptImagePolicy.maxBytes) {
    const object = await s3Client.send(
      new GetObjectCommand({ Bucket: S3_BUCKET_NAME, Key: newest.Key }),
    );
    const data = Buffer.from((await object.Body?.transformToByteArray()) ?? []);
    const mimetype = TYPE_OF_FORMAT[(await readPictureFormat(data)) ?? ''];
    if (mimetype !== undefined) picture = { data, mimetype };
  }

  if (picture === undefined) {
    logger.warn('Refused an uploaded picture of a concept page', { 'concept_page.id': pageId });
  } else {
    await payload.create({
      collection: 'concept-images',
      depth: 0,
      data: { page: pageId, key },
      file: {
        data: picture.data,
        mimetype: picture.mimetype,
        name: `${key}.${conceptImagePolicy.extensions[picture.mimetype]}`,
        size: picture.data.length,
      },
      user,
      overrideAccess: false,
    });
  }
  await Promise.all(
    found.flatMap(({ Key }) =>
      Key === undefined
        ? []
        : [s3Client.send(new DeleteObjectCommand({ Bucket: S3_BUCKET_NAME, Key }))],
    ),
  );
  return picture === undefined ? conceptProblems.notAPicture(key) : undefined;
};

/**
 * Takes the uploads for these names into the pictures of the page. A file is looked at before it
 * is taken: whatever is not a picture of an allowed type and size is deleted and named.
 *
 * Two calls may be at the same upload, like a save and its retry after the client gave up on it.
 * The one that comes second leaves the picture to the first.
 */
export const takeConceptUploads = async (
  payload: BasePayload,
  user: TypedUser,
  pageId: string,
  keys: readonly string[],
): Promise<ConceptProblem[]> => {
  const problems: ConceptProblem[] = [];
  for (const key of keys) {
    try {
      const problem = await takeConceptUpload(payload, user, pageId, key);
      if (problem !== undefined) problems.push(problem);
    } catch (error: unknown) {
      // Payload reports the duplicate key of a unique index as a failed validation
      const isTaken =
        error instanceof NoSuchKey ||
        (error instanceof ValidationError &&
          (await findConceptPicture(payload, pageId, key)) !== undefined);
      if (!isTaken) throw error;
    }
  }
  return problems;
};
