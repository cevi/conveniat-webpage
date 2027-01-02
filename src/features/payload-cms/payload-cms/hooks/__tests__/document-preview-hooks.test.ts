import {
  deletePreviewsOfDocument,
  dropOutdatedPreview,
  refreshPreview,
} from '@/features/payload-cms/payload-cms/hooks/document-preview-hooks';
import type { Document } from '@/features/payload-cms/payload-types';
import type { PayloadRequest } from 'payload';

jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));

const PDF = 'application/pdf';
const WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const packliste = {
  id: 'document-1',
  filename: 'packliste.pdf',
  mimeType: PDF,
  pdfThumbnailUrl: '/api/images/file/old.webp',
} as Document;

const queueJob = jest.fn();
const deleteImages = jest.fn();
const warn = jest.fn();

const createRequest = (waitingRuns = 0): PayloadRequest =>
  ({
    context: {},
    payload: {
      count: () => Promise.resolve({ totalDocs: waitingRuns }),
      delete: deleteImages,
      jobs: { queue: queueJob },
      logger: { warn },
    },
  }) as unknown as PayloadRequest;

/** Saves a change of a stored document the way Payload does: both hooks see the merged document. */
const save = async (change: Partial<Document>, waitingRuns = 0): Promise<Document> => {
  const request = createRequest(waitingRuns);
  const saved = (await dropOutdatedPreview({
    data: { ...packliste, ...change },
    operation: 'update',
    originalDoc: packliste,
    req: request,
  } as unknown as Parameters<typeof dropOutdatedPreview>[0])) as Document;
  await refreshPreview({
    doc: saved,
    operation: 'update',
    previousDoc: packliste,
    req: request,
  } as unknown as Parameters<typeof refreshPreview>[0]);
  return saved;
};

beforeEach(() => {
  jest.clearAllMocks();
  deleteImages.mockResolvedValue({ docs: [], errors: [] });
});

describe('the preview of a document whose file is replaced', () => {
  it('goes away with the old picture, and a new one is ordered for a PDF', async () => {
    const saved = await save({ filename: 'packliste-1.pdf' });

    expect(saved.pdfThumbnailUrl).toBeNull();
    expect(deleteImages).toHaveBeenCalledTimes(1);
    expect(queueJob).toHaveBeenCalledWith({
      task: 'generatePdfThumbnail',
      input: { documentId: 'document-1' },
    });
  });

  it('goes away for good when the new file is no PDF', async () => {
    const saved = await save({ filename: 'packliste.docx', mimeType: WORD });

    expect(saved.pdfThumbnailUrl).toBeNull();
    expect(deleteImages).toHaveBeenCalledTimes(1);
    expect(queueJob).not.toHaveBeenCalled();
  });

  it('is ordered once while a run is waiting', async () => {
    await save({ filename: 'packliste-1.pdf' }, 1);

    expect(queueJob).not.toHaveBeenCalled();
  });

  it('does not keep the save from going through when the old picture cannot be deleted', async () => {
    deleteImages.mockRejectedValue(new Error('storage is down'));

    await save({ filename: 'packliste-1.pdf' });

    expect(warn).toHaveBeenCalledTimes(1);
    expect(queueJob).toHaveBeenCalledTimes(1);
  });
});

it('keeps the preview when only the display name changes', async () => {
  const saved = await save({ title: 'Packliste' });

  expect(saved.pdfThumbnailUrl).toBe(packliste.pdfThumbnailUrl);
  expect(deleteImages).not.toHaveBeenCalled();
  expect(queueJob).not.toHaveBeenCalled();
});

it('does not hand the preview of a document to its duplicate', async () => {
  const duplicate = (await dropOutdatedPreview({
    data: { ...packliste },
    operation: 'create',
    originalDoc: packliste,
    req: createRequest(),
  } as unknown as Parameters<typeof dropOutdatedPreview>[0])) as Document;

  expect(duplicate.pdfThumbnailUrl).toBeNull();
});

it('deletes the previews together with the document', async () => {
  await deletePreviewsOfDocument({
    id: 'document-1',
    req: createRequest(),
  } as unknown as Parameters<typeof deletePreviewsOfDocument>[0]);

  expect(deleteImages).toHaveBeenCalledTimes(1);
});
