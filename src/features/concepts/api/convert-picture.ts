import type { PdfPicture } from '@/features/concepts/api/render-concept-pdf';
import sharp from 'sharp';

// ESLint cannot resolve sharp's types (its `.d.mts`), tsc can; see `upload-router.ts`
/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-return */

/** Wide enough for 150 mm at 200 dpi. */
const PDF_PICTURE_WIDTH = 1200;

/** What a file is by its content, like "png", or undefined when it is no picture. */
export const readPictureFormat = async (data: Buffer): Promise<string | undefined> => {
  try {
    const { format } = await sharp(data).metadata();
    return format;
  } catch {
    return undefined;
  }
};

/** A picture as JPEG, one of the two formats pdfkit draws. */
export const toPdfPicture = async (data: Buffer): Promise<PdfPicture> => {
  const { data: jpeg, info } = await sharp(data)
    .resize({ width: PDF_PICTURE_WIDTH, withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 85 })
    .toBuffer({ resolveWithObject: true });
  return { data: jpeg, width: info.width, height: info.height };
};

/** The SVG of a QR code as a PNG that stays sharp in print. */
export const qrCodeToPng = (svg: string): Promise<Buffer> =>
  sharp(Buffer.from(svg), { density: 300 })
    .resize({ width: 600 })
    .flatten({ background: '#ffffff' })
    .png()
    .toBuffer();
