import { environmentVariables } from '@/config/environment-variables';
import type { Document } from '@/features/payload-cms/payload-types';
import { exec } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream } from 'node:stream/web';
import { promisify } from 'node:util';
import type { Payload, TaskConfig } from 'payload';

const execAsync = promisify(exec);

/**
 * Downloads a document's file to a local path, for the command line tools of poppler. It streams,
 * because a document can be larger than the memory of the container.
 */
export const downloadPdf = async (documentUrl: string, destinationPath: string): Promise<void> => {
  const response = await fetch(documentUrl);
  if (!response.ok || response.body === null) {
    throw new Error(`Failed to fetch PDF: ${response.status} ${response.statusText}`);
  }
  await pipeline(
    Readable.fromWeb(response.body as ReadableStream),
    createWriteStream(destinationPath),
  );
};

/** The file URL of a document, which Payload stores relative to the app, as an absolute URL. */
export const absoluteDocumentUrl = (url: string): string => {
  if (!url.startsWith('/')) return url;
  const hostUrl = environmentVariables.APP_HOST_URL || 'http://localhost:3000';
  return `${hostUrl}${url}`;
};

const extractFirstPage = async (
  pdfPath: string,
  outPrefix: string,
): Promise<{ buffer: Buffer; size: number }> => {
  // Extract first page using pdftocairo
  // -singlefile ensures it outputs directly to the given path + .png
  await execAsync(`pdftocairo -png -singlefile -scale-to 400 "${pdfPath}" "${outPrefix}"`);

  const outPngPath = `${outPrefix}.png`;
  const buffer = await fs.readFile(outPngPath);
  const stat = await fs.stat(outPngPath);

  return { buffer, size: stat.size };
};

/** How the file name of every preview of a document starts, which is what ties the two together. */
export const previewFilenamePrefix = (documentId: string | number): string =>
  `${documentId}-thumb-`;

const uploadThumbnailToPayload = async (
  payload: Payload,
  documentId: string | number,
  imageBuffer: Buffer,
  size: number,
): Promise<{ id: string | number; url?: string; sizes?: { tiny?: { url?: string } } }> => {
  return payload.create({
    collection: 'images',
    data: {
      alt_de: 'PDF Thumbnail',
      alt_en: 'PDF Thumbnail',
      alt_fr: 'Miniature PDF',
      isPdfThumbnail: true,
    },
    file: {
      data: imageBuffer,
      name: `${previewFilenamePrefix(documentId)}${Math.random().toString(36).slice(2, 8)}.png`,
      mimetype: 'image/png',
      size,
    },
  }) as unknown as Promise<{
    id: string | number;
    url?: string;
    sizes?: { tiny?: { url?: string } };
  }>;
};

/**
 * Sets the preview of a document, unless its file was replaced or another run was faster since the
 * job read it. One conditional write, so nothing can change in between, and it leaves every other
 * field alone.
 *
 * @returns whether the preview was set
 */
const claimPreview = async (
  payload: Payload,
  { id, filename }: Pick<Document, 'id' | 'filename'>,
  imageUrl: string,
): Promise<boolean> => {
  const updated: unknown = await payload.db.updateOne({
    collection: 'documents',
    where: {
      and: [
        { id: { equals: id } },
        { filename: { equals: filename } },
        {
          or: [
            { pdfThumbnailUrl: { exists: false } },
            { pdfThumbnailUrl: { equals: null } },
            { pdfThumbnailUrl: { equals: '' } },
          ],
        },
      ],
    },
    data: { pdfThumbnailUrl: imageUrl },
  });
  return updated !== null;
};

export const generatePdfThumbnailTask: TaskConfig<{
  input: { documentId: string };
  output: { success: boolean; imageId?: string | number };
}> = {
  slug: 'generatePdfThumbnail',
  retries: 3,
  inputSchema: [
    {
      name: 'documentId',
      type: 'text',
      required: true,
    },
  ],
  outputSchema: [
    {
      name: 'success',
      type: 'checkbox',
    },
    {
      name: 'imageId',
      type: 'text',
    },
  ],
  handler: async ({ input, req: { payload } }) => {
    const { documentId } = input;

    payload.logger.info(`Starting PDF thumbnail generation for document ${documentId}`);

    try {
      const document_ = await payload.findByID({
        collection: 'documents',
        id: documentId,
        depth: 0,
      });

      if (document_.mimeType !== 'application/pdf' || !document_.url) {
        payload.logger.info(`Document ${documentId} is not a valid PDF or has no URL.`);
        return { output: { success: false } };
      }

      if (document_.pdfThumbnailUrl) {
        payload.logger.info(`Document ${documentId} already has a generated thumbnail. Skipping.`);
        return { output: { success: true } };
      }

      const documentUrl = absoluteDocumentUrl(document_.url);

      const tmpdir = await fs.mkdtemp(path.join(os.tmpdir(), 'pdf-thumb-'));
      const pdfPath = path.join(tmpdir, 'doc.pdf');
      const outPrefix = path.join(tmpdir, 'out');

      try {
        await downloadPdf(documentUrl, pdfPath);

        const { buffer: imgBuffer, size } = await extractFirstPage(pdfPath, outPrefix);

        const imageDocument = await uploadThumbnailToPayload(
          payload,
          document_.id,
          imgBuffer,
          size,
        );

        // We'll store the generated image's tiny URL if available, else standard URL

        const imageUrl: string = imageDocument.sizes?.tiny?.url || imageDocument.url || '';

        let isSet = false;
        try {
          isSet = await claimPreview(payload, document_, imageUrl);
        } finally {
          if (!isSet) await payload.delete({ collection: 'images', id: imageDocument.id });
        }
        if (!isSet) {
          payload.logger.info({
            'document.id': documentId,
            msg: 'Discarded a PDF preview, the document changed while it was made',
          });
          return { output: { success: false } };
        }

        payload.logger.info(`Successfully generated thumbnail for document ${documentId}`);

        return {
          output: {
            success: true,

            imageId: String(imageDocument.id),
          },
        };
      } finally {
        // Cleanup temp folder
        await fs.rm(tmpdir, { recursive: true, force: true });
      }
    } catch (error) {
      payload.logger.error({
        msg: `Failed to generate PDF thumbnail for document ${documentId}`,
        err: error instanceof Error ? error : new Error(String(error)),
      });
      throw error;
    }
  },
};
