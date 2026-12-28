import { environmentVariables } from '@/config/environment-variables';
import { loadConceptFeedback } from '@/features/concepts/api/concept-feedback';
import { loadConceptItems, questionNumbers } from '@/features/concepts/api/concept-items';
import { pictureFilename, readPictureFile } from '@/features/concepts/api/concept-pictures';
import type { PdfPicture } from '@/features/concepts/api/render-concept-pdf';
import { renderConceptPdf } from '@/features/concepts/api/render-concept-pdf';
import { CONCEPT_PATH } from '@/features/concepts/constants';
import { parseConcept } from '@/features/concepts/markdown/parse-page';
import type { ConceptViewer } from '@/features/concepts/types';
import type { ConceptPage } from '@/features/payload-cms/payload-types';
import { fetchCeviQrCodeSvg } from '@/lib/cevi-qr-code';
import { createPresignedDownloadUrl } from '@/lib/presigned-urls';
import { S3_BUCKET_NAME, s3Client } from '@/lib/s3';
import type { Locale } from '@/types/types';
import { createLogger } from '@/utils/server-logger';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { randomUUID } from 'node:crypto';
import type { BasePayload } from 'payload';
import sharp from 'sharp';

const logger = createLogger('concepts');

/** Somebody waits for the PDF, and it is as good without the code. */
const QR_CODE_TIMEOUT_MS = 4000;

/** Wide enough for 150 mm at 200 dpi. */
const PICTURE_WIDTH = 1200;

const createQrCode = async (url: string): Promise<Buffer | undefined> => {
  try {
    const svg = await fetchCeviQrCodeSvg(url, AbortSignal.timeout(QR_CODE_TIMEOUT_MS));
    return await sharp(Buffer.from(svg), { density: 300 })
      .resize({ width: 600 })
      .flatten({ background: '#ffffff' })
      .png()
      .toBuffer();
  } catch (error: unknown) {
    logger.warn('No QR code for the PDF of a concept page, it prints the link instead', { error });
    return undefined;
  }
};

/** The pictures of a page as JPEG, one of the two formats pdfkit draws. */
const loadPictures = async (
  payload: BasePayload,
  pageId: string,
  keys: readonly string[],
): Promise<Map<string, PdfPicture>> => {
  if (keys.length === 0) return new Map();
  const { docs } = await payload.find({
    collection: 'concept-images',
    where: { and: [{ page: { equals: pageId } }, { key: { in: [...keys] } }] },
    depth: 0,
    pagination: false,
  });
  const pictures = await Promise.all(
    docs.map(async (image): Promise<[string, PdfPicture] | undefined> => {
      const filename = pictureFilename(image, 'page');
      if (filename === undefined) return undefined;
      try {
        const { body } = await readPictureFile(filename);
        const { data, info } = await sharp(Buffer.from(await new Response(body).arrayBuffer()))
          .resize({ width: PICTURE_WIDTH, withoutEnlargement: true })
          .flatten({ background: '#ffffff' })
          .jpeg({ quality: 85 })
          .toBuffer({ resolveWithObject: true });
        return [image.key, { data, width: info.width, height: info.height }];
      } catch (error: unknown) {
        logger.error('A picture is missing in the PDF of a concept page', {
          error,
          'concept_image.id': image.id,
        });
        return undefined;
      }
    }),
  );
  return new Map(pictures.filter((entry) => entry !== undefined));
};

const createFilename = (page: ConceptPage): string => `${page.slug ?? 'konzept'}.pdf`;

/**
 * The PDF of a published page for one viewer, who gets the answers they see on the page and no
 * others. The caller passes the published state, never a draft.
 */
export const exportConceptPdf = async (
  payload: BasePayload,
  page: ConceptPage,
  {
    viewer,
    withAnswers,
    locale = 'de',
  }: { viewer: ConceptViewer; withAnswers: boolean; locale?: Locale },
): Promise<{ data: Buffer; filename: string }> => {
  const url = `${environmentVariables.APP_HOST_URL}${CONCEPT_PATH}/${page.slug ?? ''}`;
  const parsed = parseConcept(page.topics);
  // first the feedback, which numbers the questions of a page that was never opened
  const feedback = await loadConceptFeedback(payload, page, viewer);
  const [items, pictures, qrCode] = await Promise.all([
    loadConceptItems(payload, page.id),
    loadPictures(
      payload,
      page.id,
      parsed.pictures.map(({ key }) => key),
    ),
    createQrCode(url),
  ]);
  const data = await renderConceptPdf({
    title: page.title ?? '',
    url,
    publishedAt: page.publishedAt ?? undefined,
    parsed,
    numbers: questionNumbers(items),
    feedback: withAnswers ? feedback : undefined,
    pictures,
    qrCode,
    exportedAt: new Date(),
    locale,
  });
  return { data, filename: createFilename(page) };
};

/** Puts the PDF into the storage for an hour's download, for a client without a login. */
export const storeConceptPdf = async (
  payload: BasePayload,
  page: ConceptPage,
  options: { viewer: ConceptViewer; withAnswers: boolean },
): Promise<{ url: string; filename: string }> => {
  const { data, filename } = await exportConceptPdf(payload, page, options);
  // the storage clears `temp/` after a day, the link ends after an hour
  const key = `temp/concepts/pdf/${randomUUID()}/${filename}`;
  await s3Client.send(
    new PutObjectCommand({
      Bucket: S3_BUCKET_NAME,
      Key: key,
      Body: data,
      ContentType: 'application/pdf',
    }),
  );
  return { url: await createPresignedDownloadUrl(key), filename };
};
