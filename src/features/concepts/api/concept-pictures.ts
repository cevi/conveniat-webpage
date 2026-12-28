import { relationId } from '@/features/concepts/payload-cms/relation-id';
import type { ConceptImage } from '@/features/payload-cms/payload-types';
import { S3_BUCKET_NAME, s3Client } from '@/lib/s3';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import type { BasePayload } from 'payload';

export type PictureSize = 'thumb' | 'page';

/** The picture of a page under a name. */
export const findConceptPicture = async (
  payload: BasePayload,
  pageId: string,
  key: string,
): Promise<ConceptImage | undefined> => {
  const { docs } = await payload.find({
    collection: 'concept-images',
    where: { and: [{ page: { equals: pageId } }, { key: { equals: key } }] },
    depth: 0,
    limit: 1,
  });
  return docs[0];
};

/** Width and height of the pictures of a page, by name, so the page keeps their place. */
export const loadPictureDimensions = async (
  payload: BasePayload,
  pageId: string,
): Promise<Record<string, { width: number; height: number }>> => {
  const { docs } = await payload.find({
    collection: 'concept-images',
    where: { page: { equals: pageId } },
    depth: 0,
    pagination: false,
    select: { key: true, width: true, height: true, page: true },
  });
  return Object.fromEntries(
    docs
      .filter((image) => relationId(image.page) === pageId)
      .map(({ key, width, height }) => [key, { width: width ?? 4, height: height ?? 3 }]),
  );
};

/** The stored file of a picture in a size, or the uploaded one where it was smaller than that. */
export const pictureFilename = (image: ConceptImage, size: PictureSize): string | undefined =>
  image.sizes?.[size]?.filename ?? image.filename ?? undefined;

export const readPictureFile = async (
  filename: string,
): Promise<{ body: ReadableStream; contentType: string }> => {
  const object = await s3Client.send(
    new GetObjectCommand({ Bucket: S3_BUCKET_NAME, Key: filename }),
  );
  if (object.Body === undefined) throw new Error('The storage answered without a file');
  return {
    body: object.Body.transformToWebStream(),
    contentType: filename.endsWith('.webp') ? 'image/webp' : (object.ContentType ?? 'image/png'),
  };
};
