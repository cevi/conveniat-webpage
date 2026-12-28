import {
  cleanUpRefusedUpload,
  explainMissingUpload,
  prepareDirectUpload,
  refuseDuplicatingLargeFile,
  refuseTakenFilename,
} from '@/features/payload-cms/payload-cms/hooks/document-upload-hooks';
import type { PayloadRequest } from 'payload';

const mockSend = jest.fn();

jest.mock('@/lib/s3', () => ({
  S3_BUCKET_NAME: 'test-bucket',
  s3Client: { send: (command: unknown): unknown => mockSend(command) as unknown },
}));
jest.mock('payload', () => ({
  APIError: class APIError extends Error {
    constructor(
      message: string,
      readonly status: number,
    ) {
      super(message);
    }
  },
}));

const createRequest = ({
  file = {},
  documentsWithFile = 0,
  filesize = 0,
  language = 'de',
}: {
  file?: object;
  documentsWithFile?: number;
  filesize?: number;
  language?: string;
} = {}): PayloadRequest =>
  ({
    i18n: { language },
    file: {
      name: 'lagerfilm.mp4',
      mimetype: 'video/mp4',
      clientUploadContext: { _objectKey: 'folder-1' },
      ...file,
    },
    payload: {
      count: () => Promise.resolve({ totalDocs: documentsWithFile }),
      findByID: () => Promise.resolve({ filesize }),
      logger: { warn: jest.fn() },
    },
  }) as unknown as PayloadRequest;

const run = (hook: unknown, args: object): Promise<unknown> =>
  Promise.resolve().then(() => (hook as (args: object) => unknown)(args));

const duplicate = (filesize: number): Promise<unknown> =>
  run(refuseDuplicatingLargeFile, {
    operation: 'create',
    args: { duplicateFromID: 'document-1' },
    req: createRequest({ filesize }),
  });

beforeEach(() => {
  mockSend.mockReset().mockResolvedValue({});
});

describe('a document that could not be saved', () => {
  it('takes its uploaded file with it', async () => {
    await run(cleanUpRefusedUpload, { req: createRequest() });

    expect(mockSend).toHaveBeenCalledWith(
      expect.objectContaining({
        input: { Bucket: 'test-bucket', Key: 'folder-1/lagerfilm.mp4' },
      }),
    );
  });

  it('keeps the file when the document was written before the error', async () => {
    await run(cleanUpRefusedUpload, { req: createRequest({ documentsWithFile: 1 }) });

    expect(mockSend).not.toHaveBeenCalled();
  });

  it('touches nothing for a file that came through the server', async () => {
    await run(cleanUpRefusedUpload, {
      req: createRequest({ file: { clientUploadContext: undefined } }),
    });

    expect(mockSend).not.toHaveBeenCalled();
  });

  it('says in the language of the panel that the file is missing', async () => {
    const answer = await run(explainMissingUpload, {
      error: new Error('Invalid or expired client upload reference.'),
      req: createRequest({ language: 'en' }),
    });

    expect(answer).toMatchObject({
      status: 400,
      response: {
        errors: [{ message: 'The document was not saved because its file has not been uploaded.' }],
      },
    });
    expect(
      await run(explainMissingUpload, { error: new Error('Other'), req: createRequest() }),
    ).toBeUndefined();
  });
});

describe('saving a document whose file is in the bucket already', () => {
  it('refuses when the name was taken during the upload', async () => {
    const request = createRequest();

    await expect(
      run(refuseTakenFilename, { data: { filename: 'lagerfilm-1.mp4' }, req: request }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      run(refuseTakenFilename, { data: { filename: 'lagerfilm.mp4' }, req: request }),
    ).resolves.toEqual({ filename: 'lagerfilm.mp4' });
  });

  it('gives a file of a type the browser does not know the generic one', async () => {
    const request = createRequest({ file: { mimetype: '' } });

    await run(prepareDirectUpload, { req: request });

    expect(request.file?.mimetype).toBe('application/octet-stream');
  });
});

describe('duplicating a document', () => {
  it('is refused above what may pass through the server', async () => {
    await expect(duplicate(100 * 1024 * 1024 + 1)).rejects.toMatchObject({ status: 400 });
    await expect(duplicate(100 * 1024 * 1024)).resolves.toBeUndefined();
  });
});
