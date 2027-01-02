import { previewFilenamePrefix } from '@/features/payload-cms/payload-cms/tasks/generate-pdf-thumbnail';
import type { Document } from '@/features/payload-cms/payload-types';
import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  CollectionBeforeChangeHook,
  PayloadRequest,
} from 'payload';

/**
 * Takes the preview away in the save that brings another file, so no page shows the picture of the
 * old one, whatever the new file is. Payload gives every new file a name of its own. A new document
 * starts without a preview too, because a duplicate arrives with the one of its source.
 */
export const dropOutdatedPreview: CollectionBeforeChangeHook<Document> = ({
  data,
  operation,
  originalDoc,
}) =>
  operation === 'create' || data.filename !== originalDoc?.filename
    ? { ...data, pdfThumbnailUrl: null }
    : data;

/** Deletes every preview picture of a document. A failure leaves them behind and is only logged. */
const deletePreviews = async (
  request: PayloadRequest,
  documentId: string | number,
): Promise<void> => {
  const { payload } = request;
  try {
    const { errors } = await payload.delete({
      collection: 'images',
      where: {
        and: [
          { isPdfThumbnail: { equals: true } },
          { filename: { contains: previewFilenamePrefix(documentId) } },
        ],
      },
      depth: 0,
      req: request,
    });
    if (errors.length > 0) throw new Error(errors[0]?.message);
  } catch (error) {
    payload.logger.warn({
      err: error,
      'document.id': documentId,
      msg: 'Could not delete the old previews of a document',
    });
  }
};

/**
 * Whether a run for the document is queued that has not started. A running one may be reading the
 * file that was just replaced, so it does not count.
 */
const hasWaitingRun = async (request: PayloadRequest, documentId: string): Promise<boolean> => {
  const { totalDocs } = await request.payload.count({
    collection: 'payload-jobs',
    req: request,
    where: {
      and: [
        { taskSlug: { equals: 'generatePdfThumbnail' } },
        { 'input.documentId': { equals: documentId } },
        { processing: { not_equals: true } },
        { completedAt: { exists: false } },
        { hasError: { not_equals: true } },
      ],
    },
  });
  return totalDocs > 0;
};

/** Deletes the previews of a replaced file and queues a new one for a PDF without a preview. */
export const refreshPreview: CollectionAfterChangeHook<Document> = async ({
  doc,
  operation,
  previousDoc,
  req,
}) => {
  if (operation === 'update' && previousDoc.filename !== doc.filename) {
    await deletePreviews(req, doc.id);
  }

  const isMissingPreview =
    doc.mimeType === 'application/pdf' &&
    (typeof doc.pdfThumbnailUrl !== 'string' || doc.pdfThumbnailUrl === '');
  // an upload saves the document more than once
  if (
    isMissingPreview &&
    req.context['skipPdfThumbnail'] !== true &&
    !(await hasWaitingRun(req, doc.id))
  ) {
    await req.payload.jobs.queue({
      task: 'generatePdfThumbnail',
      input: { documentId: doc.id },
    });
  }
  return doc;
};

export const deletePreviewsOfDocument: CollectionAfterDeleteHook<Document> = async ({
  id,
  req,
}) => {
  await deletePreviews(req, id);
};
