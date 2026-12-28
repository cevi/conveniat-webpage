import {
  finishDocumentUploadHandler,
  startDocumentUploadHandler,
} from '@/features/payload-cms/payload-cms/endpoints/document-upload-endpoints';
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  HeadObjectCommand,
  ListMultipartUploadsCommand,
  ListPartsCommand,
} from '@aws-sdk/client-s3';
import type { PayloadRequest } from 'payload';

const mockSend = jest.fn();
const mockStart = jest.fn();
const mockAssertAccess = jest.fn();

jest.mock('@/lib/s3', () => ({
  S3_BUCKET_NAME: 'test-bucket',
  s3Client: { send: (command: unknown): unknown => mockSend(command) as unknown },
}));
jest.mock('@/lib/presigned-urls', () => ({
  startPresignedMultipartUpload: (...args: unknown[]): unknown => mockStart(...args) as unknown,
}));
jest.mock('payload/shared', () => ({ getSanitizedUploadFilename: (name: string): string => name }));
// Payload ships ESM only; a receipt is its context in plain JSON here
jest.mock('payload/internal', () => ({
  assertClientUploadAccess: (...args: unknown[]): unknown => mockAssertAccess(...args) as unknown,
  assertClientUploadAllowed: jest.fn(),
  getSafeFileName: ({ desiredFilename }: { desiredFilename: string }): Promise<string> =>
    Promise.resolve(desiredFilename),
  createClientUploadReceipt: ({ context, filename }: Record<string, unknown>): string =>
    JSON.stringify({ context, filename }),
  verifyClientUploadReceipt: ({ signedReceipt }: { signedReceipt: string }): unknown =>
    JSON.parse(signedReceipt) as unknown,
}));

const request = (body: unknown): PayloadRequest =>
  ({
    json: () => Promise.resolve(body),
    i18n: { language: 'de' },
    payload: { collections: { documents: { config: {} } }, logger: { warn: jest.fn() } },
  }) as unknown as PayloadRequest;

const signedReceipt = JSON.stringify({
  context: { _objectKey: 'folder-1', prefix: '', uploadId: 'upload-1', size: 10 },
  filename: 'lagerfilm.mp4',
});
const target = { Bucket: 'test-bucket', Key: 'folder-1/lagerfilm.mp4' };

const sent = (type: new (...args: never[]) => unknown): unknown[] =>
  (mockSend.mock.calls as [{ input: unknown }][])
    .filter(([command]) => command instanceof type)
    .map(([command]) => command.input);

const hoursAgo = (hours: number): Date => new Date(Date.now() - hours * 60 * 60 * 1000);

const storageWithParts = (sizes: number[]): void => {
  mockSend.mockImplementation((command: unknown) =>
    Promise.resolve(
      command instanceof ListPartsCommand
        ? {
            Parts: sizes.map((Size, index) => ({
              PartNumber: index + 1,
              ETag: `tag-${String(index + 1)}`,
              Size,
            })),
          }
        : {},
    ),
  );
};

beforeEach(() => {
  jest.resetAllMocks();
  mockSend.mockResolvedValue({});
  mockStart.mockResolvedValue({
    folder: 'folder-1',
    uploadId: 'upload-1',
    partBytes: 8,
    partUrls: ['part-1', 'part-2'],
  });
});

describe('starting the upload of a document', () => {
  it('hands out the parts and a receipt that names the upload', async () => {
    const response = await startDocumentUploadHandler(
      request({ filename: 'lagerfilm.mp4', mimeType: 'video/mp4', size: 10 }),
    );

    expect(await response.json()).toEqual({
      signedReceipt,
      filename: 'lagerfilm.mp4',
      partBytes: 8,
      partUrls: ['part-1', 'part-2'],
    });
  });

  it('starts nothing for somebody who may not write documents', async () => {
    mockAssertAccess.mockRejectedValue(new Error('Forbidden'));

    await expect(
      startDocumentUploadHandler(
        request({ filename: 'lagerfilm.mp4', mimeType: 'video/mp4', size: 10 }),
      ),
    ).rejects.toThrow('Forbidden');
    expect(mockStart).not.toHaveBeenCalled();
  });

  it.each([
    ['video/mp4', 1024 * 1024 * 1024 + 1],
    ['image/png', 100 * 1024 * 1024 + 1],
  ])('refuses %s of %d bytes', async (mimeType, size) => {
    const response = await startDocumentUploadHandler(request({ filename: 'x', mimeType, size }));

    expect(response.status).toBe(413);
    expect(mockStart).not.toHaveBeenCalled();
  });

  it('looks for abandoned uploads on every page of the listing', async () => {
    mockSend.mockImplementation((command: unknown) => {
      if (!(command instanceof ListMultipartUploadsCommand)) return Promise.resolve({});
      return Promise.resolve(
        command.input.KeyMarker === 'running' && command.input.UploadIdMarker === 'running-id'
          ? { Uploads: [{ Key: 'old', UploadId: 'old-id', Initiated: hoursAgo(25) }] }
          : {
              Uploads: [{ Key: 'running', UploadId: 'running-id', Initiated: hoursAgo(5) }],
              IsTruncated: true,
              NextKeyMarker: 'running',
              NextUploadIdMarker: 'running-id',
            },
      );
    });

    await startDocumentUploadHandler(
      request({ filename: 'lagerfilm.mp4', mimeType: 'video/mp4', size: 10 }),
    );
    await new Promise((resolve) => setImmediate(resolve));

    expect(sent(AbortMultipartUploadCommand)).toEqual([
      { Bucket: 'test-bucket', Key: 'old', UploadId: 'old-id' },
    ]);
  });

  it('drops uploads nobody finished within a day, and only those', async () => {
    mockSend.mockImplementation((command: unknown) =>
      Promise.resolve(
        command instanceof ListMultipartUploadsCommand
          ? {
              Uploads: [
                { Key: 'old', UploadId: 'old-id', Initiated: hoursAgo(25) },
                { Key: 'running', UploadId: 'running-id', Initiated: hoursAgo(5) },
              ],
            }
          : {},
      ),
    );

    await startDocumentUploadHandler(
      request({ filename: 'lagerfilm.mp4', mimeType: 'video/mp4', size: 10 }),
    );
    await new Promise((resolve) => setImmediate(resolve));

    expect(sent(AbortMultipartUploadCommand)).toEqual([
      { Bucket: 'test-bucket', Key: 'old', UploadId: 'old-id' },
    ]);
  });
});

describe('finishing the upload of a document', () => {
  it('puts together the parts the storage has', async () => {
    storageWithParts([8, 2]);

    const response = await finishDocumentUploadHandler(request({ signedReceipt }));

    expect(response.status).toBe(200);
    expect(sent(CompleteMultipartUploadCommand)).toEqual([
      {
        ...target,
        UploadId: 'upload-1',
        MultipartUpload: {
          Parts: [
            { PartNumber: 1, ETag: 'tag-1' },
            { PartNumber: 2, ETag: 'tag-2' },
          ],
        },
      },
    ]);
  });

  it('refuses while a part is missing', async () => {
    storageWithParts([8]);

    const response = await finishDocumentUploadHandler(request({ signedReceipt }));

    expect(response.status).toBe(409);
    expect(sent(CompleteMultipartUploadCommand)).toEqual([]);
  });

  it.each([
    ['is there', 10, true],
    ['is not there', undefined, false],
  ])(
    'answers a repeated request by whether the file %s',
    async (_name, ContentLength, succeeds) => {
      mockSend.mockImplementation((command: unknown) =>
        command instanceof HeadObjectCommand
          ? Promise.resolve({ ContentLength })
          : Promise.reject(new Error('NoSuchUpload')),
      );

      const answer = finishDocumentUploadHandler(request({ signedReceipt }));

      await (succeeds
        ? expect(answer).resolves.toHaveProperty('status', 200)
        : expect(answer).rejects.toThrow('NoSuchUpload'));
    },
  );
});
